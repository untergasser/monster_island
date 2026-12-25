/*
 * Sandstorms in the desert and snowstorms on the snowy mountains. From time to time one of them
 * blows for a minute. Then one sees only a few steps far, and sand or snow flies past. Who leaves
 * the desert or the snow, goes into a cave or flies high above it, is out of the storm. Rain and
 * thunderstorms are in weather.js. In the console: startStorm('sand'), startStorm('snow').
 */
'use strict';

const STORM_BLOWS = 60;           // seconds a sandstorm or a snowstorm lasts
const STORM_PAUSE = [300, 600];   // seconds until the next one: from, to
const STORM_FADE = 5;             // seconds until it has reached its full strength, or is over
const STORM_HEIGHT = [35, 90];    // meters above the ground: here it gets thinner, and here it ends
const DRIFT_GRAINS = 5000;        // so many grains of sand or flakes of snow
const DRIFT_REACH = 11;           // meters around the camera

/** Where the snow lies in the mountains: 0 below, 1 high up. Not on the volcano. */
function snowShare(x, z) {
  const isVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.foot;
  return isVolcano ? 0 : smoothstep(SNOW_LINE - 60, SNOW_LINE - 15, groundHeight(x, z));
}

/** share: how much a place belongs to the land of this storm, from 0 to 1. haze: the color of the
    air, density: how thick it is. wind: in meters per second. stretch: how long a flying grain
    looks, in seconds of its way. */
const LAND_STORMS = {
  sand: { share: (x, z) => smoothstep(0.3, 0.7, desertShare(x, z)), text: 'Ein Sandsturm!',
    haze: new THREE.Color('#c79a5c'), density: 0.085, wind: [17, -0.8, 6], stretch: 0.035,
    color: new THREE.Color('#e9c68a') },
  snow: { share: snowShare, text: 'Ein Schneesturm!', haze: new THREE.Color('#dbe5f0'),
    density: 0.075, wind: [11, -5, 7], stretch: 0.012, color: new THREE.Color('#ffffff') },
};

const stormRandom = createRandom(9191);

/** The state of both storms: how long until they change, how strong they are. here: how strong the
    stronger one is where the player is, and which one that is. */
const landStorm = { sand: null, snow: null, here: 0, kind: LAND_STORMS.sand };
for (const name of Object.keys(LAND_STORMS)) {
  landStorm[name] = { blows: false, left: lerp(...STORM_PAUSE, stormRandom()) * 0.6, strength: 0,
    isTold: false };
}

/** For the console and for trying out: 'sand' or 'snow' blows now. */
function startStorm(name) {
  Object.assign(landStorm[name], { blows: true, left: STORM_BLOWS, isTold: false });
  return name;
}

/** Sand or snow that flies past the camera with the wind, as short streaks. They move in the
    shader, which brings them back around the camera, so that they never end. */
function buildDrift() {
  const places = new Float32Array(DRIFT_GRAINS * 6);
  const ends = new Float32Array(DRIFT_GRAINS * 2);
  const chances = new Float32Array(DRIFT_GRAINS * 2);
  for (let grain = 0; grain < DRIFT_GRAINS; grain += 1) {
    const place = [0, 1, 2].map(() => stormRandom() * 2 * DRIFT_REACH);
    const chance = stormRandom();
    for (const end of [0, 1]) {
      places.set(place, (grain * 2 + end) * 3);
      ends[grain * 2 + end] = end;
      chances[grain * 2 + end] = chance;
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(places, 3));
  shape.setAttribute('end', new THREE.BufferAttribute(ends, 1));
  shape.setAttribute('chance', new THREE.BufferAttribute(chances, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, middle: { value: new THREE.Vector3() },
      amount: { value: 0 }, wind: { value: new THREE.Vector3() }, stretch: { value: 0 },
      color: { value: new THREE.Color() } },
    vertexShader: `
      uniform float time;
      uniform float amount;
      uniform float stretch;
      uniform vec3 middle;
      uniform vec3 wind;
      attribute float end;
      attribute float chance;
      varying float strength;
      void main() {
        float reach = ${DRIFT_REACH.toFixed(1)};
        vec3 flight = wind * (0.75 + 0.5 * chance);
        vec3 place = position + flight * time;
        place.y += 0.5 * sin(time * 3.0 + chance * 40.0);            // gusts
        place = middle + mod(place - middle, 2.0 * reach) - reach;
        float away = length(place - middle) / reach;
        strength = amount * smoothstep(1.0, 0.6, away) * smoothstep(0.03, 0.12, away);
        place -= flight * stretch * end;
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 color;
      varying float strength;
      void main() {
        gl_FragColor = vec4(color, 0.75 * strength);
      }`,
  });
  const grains = new THREE.LineSegments(shape, material);
  grains.name = 'drift';
  grains.frustumCulled = false;
  grains.visible = false;
  grains.renderOrder = 3;
  return grains;
}

const stormGrains = buildDrift();

/** For every picture: the storms begin and end, and sand or snow flies around the camera. */
function moveLandStorms(seconds, time, place) {
  landStorm.here = 0;
  const above = place.y - groundHeight(place.x, place.z);
  const inside = player.cave === null ? smoothstep(STORM_HEIGHT[1], STORM_HEIGHT[0], above) : 0;
  for (const [name, kind] of Object.entries(LAND_STORMS)) {
    const storm = landStorm[name];
    storm.left -= seconds;
    if (storm.left <= 0) {
      storm.blows = !storm.blows;
      storm.left = storm.blows ? STORM_BLOWS : lerp(...STORM_PAUSE, stormRandom());
      storm.isTold = false;
    }
    storm.strength = approach(storm.strength, storm.blows ? 1 : 0, seconds / STORM_FADE);
    const here = storm.strength * inside * kind.share(place.x, place.z);
    if (here > landStorm.here) {
      Object.assign(landStorm, { here, kind });
    }
    if (here > 0.3 && !storm.isTold && game.isRunning) {
      storm.isTold = true;
      showPlaceName(kind.text);
    }
  }
  const { uniforms } = stormGrains.material;
  stormGrains.visible = landStorm.here > 0.02;
  uniforms.time.value = time;
  uniforms.middle.value.copy(place);
  uniforms.amount.value = landStorm.here;
  uniforms.wind.value.set(...landStorm.kind.wind);
  uniforms.stretch.value = landStorm.kind.stretch;
  uniforms.color.value.copy(landStorm.kind.color).convertLinearToSRGB()
    .multiplyScalar(lerp(0.3, 1, weather.userData.daylight));
}

const stormHaze = new THREE.Color();

/** In a storm the air is thick with sand or snow. daylight: from 0 to 1. */
function hazeInStorm(fog, daylight) {
  const { here, kind } = landStorm;
  sky.material.uniforms.haze.value = smoothstep(0.2, 0.9, here);
  if (here === 0) {
    return;
  }
  stormHaze.copy(kind.haze).multiplyScalar(lerp(0.14, 1, daylight));
  fog.color.lerp(stormHaze, smoothstep(0, 0.5, here));
  fog.density = lerp(fog.density, kind.density, here * here);
}
