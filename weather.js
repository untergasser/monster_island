/*
 * Day and night, rain and thunderstorms. Seven minutes of daylight, then dusk, a night of 80
 * seconds with moon and stars, and dawn. From time to time it rains, and some rains turn into a
 * thunderstorm: then the sky, the haze and the light get grey, rain falls around the camera, and
 * lightning strikes from the clouds (lightning.js). The weather has its own times, which have
 * nothing to do with day and night. It depends on where the player is: it never rains in the
 * desert, the jungle has showers of its own, and in the snowy mountains it snows instead.
 * game.js makes the light, the sky and the haze from clouds, darkness, flash and daylight.
 * In the console: setWeather('rain'), setWeather('storm'), setWeather('dry'), setDayTime('night'),
 * setDayTime('day').
 */
'use strict';

const DAY_SECONDS = 420;          // so long it is light ...
const TWILIGHT = 30;              // ... then dusk and later dawn last so long ...
const NIGHT_SECONDS = 80;         // ... and in between the night
const DAY_LENGTH = DAY_SECONDS + TWILIGHT + NIGHT_SECONDS + TWILIGHT;
const DUSK = DAY_SECONDS / DAY_LENGTH;            // parts of a day: dusk begins here ...
const NIGHT = (DAY_SECONDS + TWILIGHT) / DAY_LENGTH;                  // ... the night here ...
const DAWN = (DAY_SECONDS + TWILIGHT + NIGHT_SECONDS) / DAY_LENGTH;   // ... and dawn here
const FIRST_RAIN = [300, 720];    // seconds after the start: from, to
const DRY_TIME = [420, 900];      // seconds between two rains on the island: from, to
const RAIN_TIME = [60, 100];
const STORM_TIME = [100, 160];
const STORM_CHANCE = 0.4;         // so many rains turn into a thunderstorm
const SHOWER_PAUSE = [120, 260];  // seconds between two showers of the jungle or of the snow
const SHOWER_TIME = [50, 90];
const RAIN_DROPS = 2600;
const RAIN_REACH = 30;            // meters around the camera
const RAIN_HEIGHT = 24;
const SNOW_FLAKES = 3500;
const SNOW_REACH = 18;            // meters around the camera: the flakes are denser than the rain
const SNOW_HEIGHT = 16;

const weatherRandom = createRandom(7171);

/** A random number between two. */
const between = ([low, high]) => lerp(low, high, weatherRandom());

/** Rain: short streaks around the camera. They fall in the shader, which moves them back to the
    top and around the camera, so that they never end. */
function buildRain() {
  const places = new Float32Array(RAIN_DROPS * 6);
  const ends = new Float32Array(RAIN_DROPS * 2);
  const chances = new Float32Array(RAIN_DROPS * 2);
  for (let drop = 0; drop < RAIN_DROPS; drop += 1) {
    const x = (weatherRandom() - 0.5) * 2 * RAIN_REACH;
    const y = weatherRandom() * RAIN_HEIGHT;
    const z = (weatherRandom() - 0.5) * 2 * RAIN_REACH;
    const chance = weatherRandom();
    for (const end of [0, 1]) {
      places.set([x, y, z], (drop * 2 + end) * 3);
      ends[drop * 2 + end] = end;
      chances[drop * 2 + end] = chance;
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
      amount: { value: 0 } },
    vertexShader: `
      uniform float time;
      uniform vec3 middle;
      uniform float amount;
      attribute float end;
      attribute float chance;
      void main() {
        vec3 place = position;
        float reach = ${RAIN_REACH.toFixed(1)};
        float height = ${RAIN_HEIGHT.toFixed(1)};
        place.x = middle.x + mod(place.x - middle.x + reach, 2.0 * reach) - reach;
        place.z = middle.z + mod(place.z - middle.z + reach, 2.0 * reach) - reach;
        place.y = middle.y + height * 0.6 - mod(time * 16.0 + place.y, height);
        place.y -= end * 0.8;                     // a streak, slanted a little by the wind
        place.x += end * 0.12;
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
        if (chance > amount) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // outside of the picture: no drop
        }
      }`,
    fragmentShader: `
      void main() {
        gl_FragColor = vec4(0.75, 0.8, 0.88, 0.45);
      }`,
  });
  const rain = new THREE.LineSegments(shape, material);
  rain.name = 'rain';
  rain.frustumCulled = false;
  rain.visible = false;
  return rain;
}

/** Snow: flakes around the camera that fall slowly and sway. They fall in the shader, which moves
    them back to the top and around the camera, so that they never end. */
function buildSnowfall() {
  const places = new Float32Array(SNOW_FLAKES * 3);
  const chances = new Float32Array(SNOW_FLAKES);
  for (let flake = 0; flake < SNOW_FLAKES; flake += 1) {
    places.set([(weatherRandom() - 0.5) * 2 * SNOW_REACH, weatherRandom() * SNOW_HEIGHT,
      (weatherRandom() - 0.5) * 2 * SNOW_REACH], flake * 3);
    chances[flake] = weatherRandom();
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(places, 3));
  shape.setAttribute('chance', new THREE.BufferAttribute(chances, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, middle: { value: new THREE.Vector3() },
      amount: { value: 0 }, light: { value: 1 }, halfHeight: { value: 300 } },
    vertexShader: `
      uniform float time;
      uniform vec3 middle;
      uniform float amount;
      uniform float halfHeight;                   // of the picture, in pixels
      attribute float chance;
      void main() {
        vec3 place = position;
        float reach = ${SNOW_REACH.toFixed(1)};
        float height = ${SNOW_HEIGHT.toFixed(1)};
        place.x += 0.6 * sin(time * 0.9 + chance * 40.0);
        place.z += 0.6 * cos(time * 0.7 + chance * 70.0);
        place.x = middle.x + mod(place.x - middle.x + reach, 2.0 * reach) - reach;
        place.z = middle.z + mod(place.z - middle.z + reach, 2.0 * reach) - reach;
        place.y = middle.y + height * 0.6 - mod(time * (1.2 + chance) + place.y, height);
        vec4 seen = viewMatrix * vec4(place, 1.0);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = 0.09 * halfHeight * projectionMatrix[1][1] / max(3.0, -seen.z);
        if (chance > amount) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // outside of the picture: no flake
        }
      }`,
    // A bluish rim: so the white flakes are also seen against the white snow
    fragmentShader: `
      uniform float light;
      void main() {
        float fromMiddle = length(gl_PointCoord - 0.5) * 2.0;
        if (fromMiddle > 1.0) {
          discard;
        }
        vec3 color = mix(vec3(1.0), vec3(0.6, 0.68, 0.82), smoothstep(0.35, 0.9, fromMiddle));
        gl_FragColor = vec4(color * light, 0.9);
      }`,
  });
  const snow = new THREE.Points(shape, material);
  snow.name = 'snowfall';
  snow.frustumCulled = false;
  snow.visible = false;
  return snow;
}

/** Showers of a region: whether it falls now, and how long until that changes. */
const makeShower = () => ({ isFalling: false, left: between(SHOWER_PAUSE) * 0.5 });

function buildWeather() {
  const group = new THREE.Group();
  group.name = 'weather';
  const rain = buildRain();
  const snow = buildSnowfall();
  group.add(rain, snow, bolts);
  group.userData = {
    rain, snow, state: 'dry', left: between(FIRST_RAIN), isStormNext: false,
    jungle: makeShower(), mountains: makeShower(),
    // What the player sees where she is: rain and snow, how grey the sky is, how dark
    wetness: 0, snowing: 0, clouds: 0, darkness: 0,
    isStorm: false, flash: 0, nextStrike: 0, dayTime: 0.03 * DAY_LENGTH, daylight: 1, dusk: 0,
  };
  return group;
}

const weather = buildWeather();

/** The weather after this one. */
function nextWeather(data) {
  if (data.state === 'dry') {
    data.state = 'rain';
    data.left = between(RAIN_TIME);
    data.isStormNext = weatherRandom() < STORM_CHANCE;
  } else if (data.state === 'rain' && data.isStormNext) {
    data.state = 'storm';
    data.left = between(STORM_TIME);
    data.isStormNext = false;
  } else if (data.state === 'storm') {
    data.state = 'rain';
    data.left = 30 + weatherRandom() * 30;
  } else {
    data.state = 'dry';
    data.left = between(DRY_TIME);
  }
}

/** For the console and for trying out: 'dry', 'rain' or 'storm' now, on the whole island. The
    showers of the jungle and of the snow stop for a while. */
function setWeather(state) {
  const data = weather.userData;
  data.state = state;
  data.isStormNext = false;
  data.left = state === 'dry' ? between(DRY_TIME) : between(STORM_TIME);
  for (const shower of [data.jungle, data.mountains]) {
    Object.assign(shower, { isFalling: false, left: between(SHOWER_PAUSE) });
  }
  return state;
}

/** For the console and for trying out: 'day' or 'night' now. */
function setDayTime(time) {
  weather.userData.dayTime = (time === 'night' ? NIGHT + 0.01 : 0.03) * DAY_LENGTH;
  return time;
}

/** How much daylight there is at a time of day: 1 by day, 0 at night. dusk: how red the light
    is at dusk and dawn, 0 to 1. */
function lightOfDay(data) {
  const part = data.dayTime / DAY_LENGTH;
  let daylight = 1;
  if (part > DUSK && part < NIGHT) {
    daylight = smoothstep(NIGHT, DUSK, part);
  } else if (part >= NIGHT && part < DAWN) {
    daylight = 0;
  } else if (part >= DAWN) {
    daylight = smoothstep(DAWN, 1, part);
  }
  data.daylight = daylight;
  data.dusk = Math.max(0, 1 - Math.abs(daylight - 0.5) * 2) * (part > 0.5 ? 1 : 0.6);
}

/** Moves a number toward a goal, at most by step. */
function approach(value, goal, step) {
  return value + clamp(goal - value, -step, step);
}

/** The showers of the jungle or of the snowy mountains begin and end. */
function moveShower(shower, seconds) {
  shower.left -= seconds;
  if (shower.left <= 0) {
    shower.isFalling = !shower.isFalling;
    shower.left = between(shower.isFalling ? SHOWER_TIME : SHOWER_PAUSE);
  }
}

/** What falls from the sky at x, z: rain and snow, from 0 to 1, and how much of a thunderstorm
    is there. It never rains in the desert, the jungle has showers of its own, and in the snowy
    mountains it snows instead. */
function weatherAt(data, x, z) {
  const desert = desertShare(x, z);
  const snowy = snowShare(x, z);                              // see storms.js
  const island = data.state === 'dry' ? 0 : 1;
  const jungle = data.jungle.isFalling ? jungleShare(x, z) : 0;
  const mountains = data.mountains.isFalling ? 1 : 0;
  return {
    rain: Math.max(island, jungle) * (1 - desert) * (1 - snowy),
    snow: Math.max(island, mountains) * snowy,
    storm: data.state === 'storm' ? (1 - desert) * (1 - snowy) : 0,
  };
}

/** For every picture: the time of day goes on, the weather changes, rain or snow falls, and in a
    thunderstorm lightning strikes somewhere near. */
function moveWeather(seconds, time, place) {
  const data = weather.userData;
  data.dayTime = (data.dayTime + seconds) % DAY_LENGTH;
  lightOfDay(data);
  data.left -= seconds;
  if (data.left <= 0) {
    nextWeather(data);
  }
  moveShower(data.jungle, seconds);
  moveShower(data.mountains, seconds);
  const here = weatherAt(data, place.x, place.z);
  data.wetness = approach(data.wetness, here.rain, seconds / 12);
  data.snowing = approach(data.snowing, here.snow, seconds / 12);
  data.clouds = Math.max(data.wetness, 0.6 * data.snowing);
  data.darkness = approach(data.darkness, here.storm, seconds / 10);
  data.isStorm = data.state === 'storm' && data.darkness > 0.5;
  data.flash = Math.max(0, data.flash - seconds * 5);
  if (data.isStorm) {
    data.nextStrike -= seconds;
    if (data.nextStrike <= 0) {
      const angle = weatherRandom() * Math.PI * 2;
      const distance = 80 + weatherRandom() * 600;
      const x = place.x + Math.cos(angle) * distance;
      const z = place.z + Math.sin(angle) * distance;
      strikeFromSky(x, Math.max(0, groundHeight(x, z)), z);
      data.nextStrike = 3 + weatherRandom() * 6;
    }
  }
  showFalling(data.rain, data.wetness, time, place);
  showFalling(data.snow, data.snowing, time, place);
  data.snow.material.uniforms.light.value = lerp(0.35, 1, data.daylight);
  data.snow.material.uniforms.halfHeight.value = renderer.domElement.height / 2;
}

/** Rain or snow around the camera, as much as there is. Not in caves. */
function showFalling(drops, amount, time, place) {
  drops.visible = amount > 0.02 && player.cave === null;
  drops.material.uniforms.time.value = time;
  drops.material.uniforms.middle.value.copy(place);
  drops.material.uniforms.amount.value = amount;
}
