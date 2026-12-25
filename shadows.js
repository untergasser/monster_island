/*
 * Shadows. Below everything that walks or flies is a soft round spot: one InstancedMesh for all of
 * them, so that the graphics card draws them at once. For every picture they are put together anew:
 * clearShadows(), then addShadow() for each one, then finishShadows().
 * Trees and rocks stand still: their shadows are painted into one picture of the ground around the
 * camera, anew when the camera has moved a few meters. The ground and the small plants read it.
 */
'use strict';

const MOST_SHADOWS = 160;
const SHADOW_HEIGHT = 25;         // meters: from so high up nobody sees a shadow any more

/** A round spot, dark in the middle and fading toward its edge. */
function paintSoftSpot() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const pen = canvas.getContext('2d');
  const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255, 255, 255, 1)');
  fade.addColorStop(0.45, 'rgba(255, 255, 255, 0.8)');
  fade.addColorStop(0.8, 'rgba(255, 255, 255, 0.22)');
  fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function buildShadows() {
  const spot = new THREE.PlaneGeometry(2.5, 2.5).rotateX(-Math.PI / 2);
  // Drawn a little nearer to the camera than it is, so that the ground does not cover it
  const material = new THREE.MeshBasicMaterial({ color: '#141c12', map: paintSoftSpot(),
    transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const copies = new THREE.InstancedMesh(spot, material, MOST_SHADOWS);
  copies.name = 'shadows';
  copies.frustumCulled = false;
  copies.count = 0;
  return copies;
}

const shadows = buildShadows();
const shadowSlope = new THREE.Vector3();

function clearShadows() {
  shadows.count = 0;
}

/** A shadow on the ground below a place. radius: of the thing that throws it. The higher the
    thing is above the ground, the smaller its shadow. */
function addShadow(x, y, z, radius) {
  const ground = floorAt(x, y + 0.5, z);
  const above = y - ground.height;
  const isOverWater = ground.cave === null && ground.height < waterLevel(x, z);
  if (radius === 0 || above > SHADOW_HEIGHT || isOverWater || shadows.count >= MOST_SHADOWS) {
    return;
  }
  // It lies flat on the slope
  shadowSlope.copy(UP_AXIS);
  if (ground.cave === null) {
    const reach = Math.max(0.4, radius);
    shadowSlope.set(groundHeight(x - reach, z) - groundHeight(x + reach, z), 2 * reach,
      groundHeight(x, z - reach) - groundHeight(x, z + reach)).normalize();
  }
  placeTurn.setFromUnitVectors(UP_AXIS, shadowSlope);
  placeSpot.set(x, ground.height + 0.03, z);
  placeSize.setScalar(radius * (1 - 0.6 * clamp(above / SHADOW_HEIGHT, 0, 1)));
  shadows.setMatrixAt(shadows.count, placeMatrix.compose(placeSpot, placeTurn, placeSize));
  shadows.count += 1;
}

function finishShadows() {
  shadows.instanceMatrix.needsUpdate = true;
}


// ----- The shadows of trees and rocks -----

const SHADE_PIXELS = 512;         // pixels along each side of the picture
const SHADE_REACH = 96;           // meters from the camera to the edges of the picture
const SHADE_LENGTH = 0.667;       // so long is the shadow of a thing that is 1 m high
const SHADE_ANGLE = Math.atan2(-300, -400);      // away from the sun, see SUN_PLACE in game.js

/** Paints one shadow of its kind, 128 x 128 pixels: it falls to the right. */
function paintShadow(paint) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const pen = canvas.getContext('2d');
  const spot = (x, y, radius, strength) => {
    const fade = pen.createRadialGradient(x, y, 0, x, y, radius);
    fade.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
    fade.addColorStop(0.6, `rgba(0, 0, 0, ${strength * 0.75})`);
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    pen.fillStyle = fade;
    pen.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  };
  paint(pen, spot);
  return canvas;
}

/** A leafy crown with gaps, a spruce, the star of a palm and a solid thing. */
const SHADOW_PICTURES = {
  crown: paintShadow((pen, spot) => {
    for (let k = 0; k < 46; k += 1) {
      const angle = k * 2.4;
      const out = 47 * Math.sqrt(k / 46);
      spot(64 + Math.cos(angle) * out, 64 + Math.sin(angle) * out, 11 + 7 * hash(k, 1, 7), 0.62);
    }
  }),
  spruce: paintShadow((pen, spot) => {
    for (let x = 6; x < 126; x += 5) {
      const half = 58 * (1 - x / 130);
      for (const side of [-0.62, 0, 0.62]) {
        spot(x, 64 + side * half, 4 + half * 0.42, 0.5);
      }
    }
  }),
  palm: paintShadow((pen, spot) => {
    for (let frond = 0; frond < 10; frond += 1) {
      const angle = (frond / 10) * Math.PI * 2 + 0.2;
      for (let out = 0; out < 58; out += 4) {
        spot(64 + Math.cos(angle) * out, 64 + Math.sin(angle) * out, 9 * (1 - out / 80), 0.55);
      }
    }
  }),
  solid: paintShadow((pen, spot) => {
    spot(64, 64, 63, 0.8);
    spot(64, 64, 50, 0.5);
  }),
};

/** The shadows of the crowds of nature.js: which picture, between which heights the thing is
    leafy or solid, and how wide it is there. All as a share of its size. */
const SHADOW_SHAPES = {
  spruce: ['spruce', 0, 1, 0.46], snowSpruce: ['spruce', 0, 1, 0.46],
  leafTree: ['crown', 0.42, 0.98, 0.62], birch: ['crown', 0.36, 0.98, 0.42],
  jungleTree: ['crown', 0.7, 0.92, 0.66], palm: ['palm', 5.6, 7.6, 6.4],
  cactus: ['solid', 0, 0.95, 0.18], bush: ['crown', 0, 1.1, 2.1], boulder: ['solid', 0, 0.8, 2],
  cliff: ['solid', 0, 2.3, 2.6], crag: ['solid', 0, 2.6, 2.4], giantTree: ['crown', 21, 60, 38],
};

const shadeCanvas = document.createElement('canvas');
shadeCanvas.width = SHADE_PIXELS;
shadeCanvas.height = SHADE_PIXELS;
const shadePen = shadeCanvas.getContext('2d');

/** For the shaders: the picture, and where its middle is (x, z) and how dark the shadows are. */
const shade = {
  picture: { value: new THREE.CanvasTexture(shadeCanvas) },
  place: { value: new THREE.Vector3(0, 0, 0) },
};
shade.picture.value.flipY = false;
shade.picture.value.generateMipmaps = false;
shade.picture.value.minFilter = THREE.LinearFilter;

/** shadeAt() says how much shadow lies on a place (x, z), from 0 to 1. */
const SHADE_SHADER = `
  uniform sampler2D shadePicture;
  uniform vec3 shadePlace;
  float shadeAt(vec2 place) {
    vec2 spot = (place - shadePlace.xy) / ${(2 * SHADE_REACH).toFixed(1)};
    float toEdge = max(abs(spot.x), abs(spot.y)) * 2.0;
    return (1.0 - texture2D(shadePicture, spot + 0.5).r)
      * (1.0 - smoothstep(0.85, 1.0, toEdge)) * shadePlace.z;
  }`;

/** Paints the shadow of one thing. pen: moved to the foot of the thing, x runs along the shadow. */
function drawThingShadow([picture, from, to, width], thing) {
  const [wide, tall] = thing.size;
  const across = width * wide;
  const near = from * tall * SHADE_LENGTH;
  const far = to * tall * SHADE_LENGTH;
  if (picture === 'spruce') {
    shadePen.drawImage(SHADOW_PICTURES.spruce, -0.1 * across, -across / 2, far + 0.1 * across,
      across);
    return;
  }
  const length = Math.hypot(far - near, across);
  shadePen.drawImage(SHADOW_PICTURES[picture], (near + far) / 2 - length / 2, -across / 2, length,
    across);
  if (from > 0) {
    shadePen.fillStyle = 'rgba(0, 0, 0, 0.5)';                       // the trunk
    shadePen.fillRect(0, -0.03 * across, near, 0.06 * across);
  }
}

/** An empty picture: no shadows. */
function clearShade() {
  shadePen.setTransform(1, 0, 0, 1, 0, 0);
  shadePen.fillStyle = '#ffffff';
  shadePen.fillRect(0, 0, SHADE_PIXELS, SHADE_PIXELS);
}

/** Paints the shadows of a crowd of trees or rocks (see nature.js) that are near x, z. */
function shadeCrowd(crowd, x, z) {
  const shape = SHADOW_SHAPES[crowd.name];
  const perMeter = SHADE_PIXELS / (2 * SHADE_REACH);
  const cos = Math.cos(SHADE_ANGLE) * perMeter;
  const sin = Math.sin(SHADE_ANGLE) * perMeter;
  const reach = SHADE_REACH + 12;
  for (const part of crowd.parts) {
    if (part.left > x + reach || part.right < x - reach || part.top > z + reach
        || part.bottom < z - reach) {
      continue;
    }
    for (const i of part.list) {
      const thing = crowd.things[i];
      if (Math.abs(thing.x - x) < reach && Math.abs(thing.z - z) < reach
          && thing.isOverhead !== true) {
        shadePen.setTransform(cos, sin, -sin, cos, (thing.x - x + SHADE_REACH) * perMeter,
          (thing.z - z + SHADE_REACH) * perMeter);
        drawThingShadow(shape, thing);
      }
    }
  }
}

/** The finished picture goes to the graphics card. */
function showShade(x, z) {
  shade.picture.value.needsUpdate = true;
  shade.place.value.x = x;
  shade.place.value.y = z;
}

/** The pieces of work for the shadows of all trees and rocks around x, z, one after the other. */
function shadeWork(crowds, x, z) {
  const withShadow = crowds.filter((crowd) => SHADOW_SHAPES[crowd.name] !== undefined);
  return [clearShade, ...withShadow.map((crowd) => () => shadeCrowd(crowd, x, z)),
    () => showShade(x, z)];
}
