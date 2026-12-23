/*
 * Day and night, rain and thunderstorms. A day lasts ten minutes: seven minutes of daylight,
 * then dusk, two minutes of night with moon and stars, and dawn. From time to time it rains,
 * and some rains turn into a thunderstorm: then the sky, the haze and the light get grey, rain
 * falls around the camera, and lightning strikes from the clouds (lightning.js). game.js makes
 * the light, the sky and the haze from wetness, darkness, flash and daylight.
 * In the console: setWeather('rain'), setWeather('storm'), setWeather('dry'), setDayTime('night'),
 * setDayTime('day').
 */
'use strict';

const DAY_LENGTH = 600;           // seconds for a day and a night
const DUSK = 0.7;                 // parts of a day: dusk begins here ...
const NIGHT = 0.75;               // ... the night here ...
const DAWN = 0.95;                // ... and dawn here
const FIRST_RAIN = 240;           // seconds after the start
const DRY_TIME = [300, 480];      // seconds between two rains: from, to
const RAIN_TIME = [60, 100];
const STORM_TIME = [100, 160];
const STORM_CHANCE = 0.65;        // so many rains turn into a thunderstorm
const RAIN_DROPS = 2600;
const RAIN_REACH = 30;            // meters around the camera
const RAIN_HEIGHT = 24;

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

function buildWeather() {
  const group = new THREE.Group();
  group.name = 'weather';
  const rain = buildRain();
  group.add(rain, bolts);
  group.userData = {
    rain, state: 'dry', left: FIRST_RAIN, isStormNext: false, wetness: 0, darkness: 0,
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

/** For the console and for trying out: 'dry', 'rain' or 'storm' now. */
function setWeather(state) {
  const data = weather.userData;
  data.state = state;
  data.isStormNext = false;
  data.left = state === 'dry' ? between(DRY_TIME) : between(STORM_TIME);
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

/** For every picture: the time of day goes on, the weather changes, rain falls, and in a
    thunderstorm lightning strikes somewhere near. */
function moveWeather(seconds, time, place) {
  const data = weather.userData;
  data.dayTime = (data.dayTime + seconds) % DAY_LENGTH;
  lightOfDay(data);
  data.left -= seconds;
  if (data.left <= 0) {
    nextWeather(data);
  }
  const isWet = data.state !== 'dry';
  data.wetness = approach(data.wetness, isWet ? 1 : 0, seconds / 12);
  data.darkness = approach(data.darkness, data.state === 'storm' ? 1 : 0, seconds / 10);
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
  const { rain } = data;
  rain.visible = data.wetness > 0.02 && player.cave === null;
  rain.material.uniforms.time.value = time;
  rain.material.uniforms.middle.value.copy(place);
  rain.material.uniforms.amount.value = data.wetness;
}
