/*
 * All sounds are made here, with the Web Audio of the browser: noise and plain tones, filtered and
 * shaped. There are no recordings and no files. One hears where she is: the sea, lakes, the river
 * and its waterfall, meadows, forests, the jungle, the desert, the mountains, caves, the pyramid,
 * the volcano, under water, at night, in rain and in storms. One hears her jumps and splashes, and
 * a fanfare when she takes a sword. The monsters call in voices.js. The browser allows sound only
 * after a click, a tap or a key. T, a button in the pause and a button of a controller turn it off
 * and on again.
 */
'use strict';

const SOUND_VOLUME = 0.6;         // of everything together
const LOOK_EVERY = 0.3;           // seconds: so often it is checked where she is
const WATERFALL = { x: 308, z: -325 };        // where the river falls from the high plain
const RAIN_SECONDS = 4;           // so long is the rain until it begins again

const soundRandom = createRandom(6006);
/** A number from a range [from, to]. */
const randomIn = ([from, to]) => lerp(from, to, soundRandom());
/** Does one hear something now? */
const isSoundOn = () => audio.context !== null && audio.context.state === 'running';

/** What the sounds need. place: where she is, see describePlace(). due: when the next bird, drop
    and so on comes, in the time of the sound. */
const audio = {
  context: null, isOff: false, master: null, muffle: null, echo: null, whiteNoise: null,
  brownNoise: null, layers: null, engine: null, place: null, nextLook: 0, due: {},
};


// ----- On and off -----

/** The browser allows sound only after the player has clicked, tapped or pressed a key. */
function mayPlaySound() {
  return navigator.userActivation === undefined || navigator.userActivation.hasBeenActive;
}

/** Sound on, unless it is turned off, the game stands still or the page is hidden. */
function wakeSound() {
  if (audio.isOff || game.isPaused || document.hidden || !mayPlaySound()) {
    return;
  }
  if (audio.context === null) {
    buildSound(new AudioContext());
  }
  audio.context.resume();
}

function restSound() {
  if (audio.context !== null) {
    audio.context.suspend();
  }
}

/** T or the button in the pause. */
function toggleSound() {
  audio.isOff = !audio.isOff;
  byId('sound').textContent = audio.isOff ? 'Ton einschalten' : 'Ton ausschalten';
  if (audio.isOff) {
    restSound();
  } else {
    wakeSound();
  }
}

/** Called by game.js once the game is there. */
function listenForSound() {
  for (const type of ['keydown', 'pointerup', 'mousedown', 'touchend']) {
    window.addEventListener(type, wakeSound);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      restSound();
    } else {
      wakeSound();
    }
  });
}


// ----- The building blocks -----

/** Some seconds of noise: white, or brown and soft like the sea far away. */
function makeNoise(context, isBrown) {
  const noise = context.createBuffer(1, 3 * context.sampleRate, context.sampleRate);
  const data = noise.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    const white = soundRandom() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = isBrown ? last * 3.5 : white;
  }
  return noise;
}

/** One drop, at a random time of the loop: a short ring that fades fast. rise: so many times
    higher it ends than it begins. */
function addDrop(data, rate, { pitch, rise = 1, length, volume }) {
  const start = Math.floor(soundRandom() * data.length);
  const count = Math.floor(length * rate);
  let turn = 0;
  for (let i = 0; i < count; i += 1) {
    const part = i / count;
    turn += (2 * Math.PI * pitch * lerp(1, rise, part)) / rate;
    data[(start + i) % data.length] += volume * (1 - part) ** 3 * Math.sin(turn);
  }
}

/** Rain, drop by drop, so that it does not sound like plain noise: many ticks, few of them near,
    and some deeper plops into puddles. */
function makeRain(context) {
  const rate = context.sampleRate;
  const rain = context.createBuffer(1, RAIN_SECONDS * rate, rate);
  const data = rain.getChannelData(0);
  for (let drop = 0; drop < RAIN_SECONDS * 300; drop += 1) {
    addDrop(data, rate, { pitch: randomIn([1500, 4500]), length: randomIn([0.002, 0.007]),
      volume: 0.06 + 0.8 * soundRandom() ** 4 });
  }
  for (let drop = 0; drop < RAIN_SECONDS * 12; drop += 1) {
    addDrop(data, rate, { pitch: randomIn([500, 1300]), rise: 1.7,
      length: randomIn([0.015, 0.035]), volume: randomIn([0.2, 0.6]) });
  }
  return rain;
}

function makeFilter(type, frequency, q = 1) {
  const filter = audio.context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  return filter;
}

function makeGain(volume) {
  const gain = audio.context.createGain();
  gain.gain.value = volume;
  return gain;
}

/** A sound that goes on: noise through a filter, as loud as setLayer() says. */
function makeLayer(noise, type, frequency, q) {
  const source = audio.context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = makeFilter(type, frequency, q);
  const level = makeGain(0);
  source.connect(filter).connect(level).connect(audio.muffle);
  source.start(0, soundRandom() * 2);
  return { filter, level };
}

/** The layer glides to a new volume, and its filter to a new frequency. */
function setLayer(layer, volume, frequency) {
  const now = audio.context.currentTime;
  layer.level.gain.setTargetAtTime(volume, now, 0.4);
  if (frequency !== undefined) {
    layer.filter.frequency.setTargetAtTime(frequency, now, 0.6);
  }
}

/** The motor of the airplane: two rough tones a little apart, and the air behind the propeller.
    Its blades chop both into a rattle. */
function makeEngine() {
  const filter = makeFilter('lowpass', 500, 2);
  const level = makeGain(0);
  // Every beat of a blade begins loud and dies away: a rising saw turns the volume down
  const chop = makeGain(0.55);
  const blades = audio.context.createOscillator();
  blades.type = 'sawtooth';
  blades.frequency.value = 12;
  blades.connect(makeFilter('lowpass', 120)).connect(makeGain(-0.45)).connect(chop.gain);
  blades.start();
  const air = audio.context.createBufferSource();
  air.buffer = audio.brownNoise;
  air.loop = true;
  air.connect(makeGain(1.5)).connect(filter);
  air.start();
  filter.connect(chop).connect(level).connect(audio.muffle);
  const tones = [1, 1.51].map((ratio) => {
    const tone = audio.context.createOscillator();
    tone.type = 'sawtooth';
    tone.frequency.value = 60 * ratio;
    tone.connect(filter);
    tone.start();
    return { tone, ratio };
  });
  return { filter, level, tones, blades };
}

/** Everything that lasts. muffle: under water it lets only deep sounds through. echo: what is sent
    there comes back a few times, for the caves. */
function buildSound(context) {
  audio.context = context;
  audio.master = makeGain(SOUND_VOLUME);
  const limiter = context.createDynamicsCompressor();               // never too loud
  audio.muffle = makeFilter('lowpass', 20000);
  audio.muffle.connect(audio.master).connect(limiter).connect(context.destination);

  audio.echo = makeGain(1);
  const delay = context.createDelay(1);
  delay.delayTime.value = 0.23;
  const damp = makeFilter('lowpass', 2500);
  const back = makeGain(0.4);
  audio.echo.connect(delay).connect(damp).connect(audio.muffle);
  damp.connect(back).connect(delay);

  audio.whiteNoise = makeNoise(context, false);
  audio.brownNoise = makeNoise(context, true);
  audio.layers = {
    sea: makeLayer(audio.brownNoise, 'lowpass', 600, 0.7),
    wind: makeLayer(audio.brownNoise, 'bandpass', 400, 1),
    howl: makeLayer(audio.whiteNoise, 'bandpass', 700, 12),
    water: makeLayer(audio.whiteNoise, 'bandpass', 1100, 0.6),
    rain: makeLayer(makeRain(context), 'lowpass', 7000, 0.5),
    rumble: makeLayer(audio.brownNoise, 'lowpass', 110, 1.5),
  };
  audio.engine = makeEngine();
}

/** A gain that rises to a volume, keeps it until hold seconds, and fades away again. */
function makeFade(start, length, volume, attack, hold = 0) {
  const fade = makeGain(0);
  fade.gain.setValueAtTime(0, start);
  fade.gain.linearRampToValueAtTime(volume, start + attack);
  if (hold > attack) {
    fade.gain.setValueAtTime(volume, start + hold);
  }
  fade.gain.exponentialRampToValueAtTime(0.001, start + length);
  return fade;
}

/** A tone that glides from one pitch to another. */
function playTone(out, start, { from, to = from, length, volume, wave = 'sine', attack = 0.02,
  hold = 0 }) {
  const tone = audio.context.createOscillator();
  tone.type = wave;
  tone.frequency.setValueAtTime(from, start);
  tone.frequency.exponentialRampToValueAtTime(to, start + length);
  tone.connect(makeFade(start, length, volume, attack, hold)).connect(out);
  tone.start(start);
  tone.stop(start + length + 0.05);
}

/** Noise through a filter that glides from one frequency to another. isSoft: the brown noise. */
function playNoise(out, start, { type = 'bandpass', from, to = from, q = 1, length, volume,
  attack = 0.02, isSoft = false }) {
  const source = audio.context.createBufferSource();
  source.buffer = isSoft ? audio.brownNoise : audio.whiteNoise;
  const filter = makeFilter(type, from, q);
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  source.connect(filter).connect(makeFade(start, length, volume, attack)).connect(out);
  source.start(start, soundRandom() * 1.5);
  source.stop(start + length + 0.05);
}

/** Where a short sound comes from: so loud, and more from the left (-1) or from the right (1). In a
    cave it echoes. */
function makeSpot(volume, pan = 0) {
  const spot = makeGain(volume);
  let end = spot;
  if (audio.context.createStereoPanner !== undefined) {
    const panner = audio.context.createStereoPanner();
    panner.pan.value = clamp(pan, -1, 1);
    spot.connect(panner);
    end = panner;
  }
  end.connect(audio.muffle);
  if (player.cave !== null) {
    end.connect(audio.echo);
  }
  return spot;
}

/** Is it time for the next sound of a kind? Then the one after it comes in shortest to longest
    seconds. */
function isDue(name, shortest, longest) {
  const now = audio.context.currentTime;
  if (now < (audio.due[name] ?? 0)) {
    return false;
  }
  audio.due[name] = now + randomIn([shortest, longest]);
  return true;
}


// ----- Where she is -----

/** How near the sea is, from 0 to 1: in it, or some meters from its shore. */
function nearSea(x, z) {
  for (const away of [0, 15, 35, 65]) {
    for (let k = 0; k < 8; k += 1) {
      const angle = (k / 8) * Math.PI * 2;
      const seaX = x + Math.cos(angle) * away;
      const seaZ = z + Math.sin(angle) * away;
      if (groundHeight(seaX, seaZ) < -0.3 && waterLevel(seaX, seaZ) === 0) {
        return 1 - away / 90;
      }
    }
  }
  return 0;
}

/** What one can hear at her place: every share from 0 to 1. */
function describePlace() {
  const { x, y, z } = player;
  const cave = player.cave === null ? null : player.cave.cave;
  const river = riverAt(x, z);
  const desert = desertShare(x, z);
  const jungle = jungleShare(x, z);
  const hasTrees = smoothstep(TREE_LINE, TREE_LINE - 35, y);
  const forest = forestShare(x, z) * (1 - jungle) * hasTrees;
  const snow = smoothstep(SNOW_LINE - 40, SNOW_LINE, y);
  const toVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  return {
    cave, sea: nearSea(x, z), desert, jungle, forest, snow,
    lake: smoothstep(25, 0, outsideOfLakes(x, z)),
    river: river === null ? 0 : smoothstep(45, river.width / 2, river.distance),
    falls: smoothstep(170, 15, Math.hypot(x - WATERFALL.x, z - WATERFALL.z)),
    high: smoothstep(100, 220, y),
    meadow: forest < 0.3 && jungle < 0.3 && desert < 0.3 && y < 150,
    volcano: smoothstep(520, 150, toVolcano),
    toVolcano,
    night: 1 - weather.userData.daylight,
    under: view.under,
  };
}


// ----- The sounds of the surroundings -----

/** The lasting sounds: waves, wind, water, rain, the volcano and the airplane. */
function playLayers(place, time) {
  const { layers } = audio;
  const outside = place.cave === null ? 1 : 0;
  // Waves come and go
  const wave = 0.65 + 0.35 * Math.sin(time * 0.8) * Math.sin(time * 0.31);
  setLayer(layers.sea, outside * 0.35 * place.sea * wave, 350 + 500 * wave * wave);
  const gust = 0.6 + 0.4 * Math.sin(time * 0.53) * Math.sin(time * 0.17);
  const rain = weather.userData.wetness;
  // Sand and snow storms howl, a thunderstorm blows too
  const storm = Math.max(landStorm.here, weather.userData.isStorm ? 0.6 * rain : 0);
  const height = Math.max(0, camera.position.y - groundHeight(player.x, player.z));
  const flight = player.plane === null ? 0 : smoothstep(5, 120, height);
  const windy = Math.max(0.12 + 0.45 * place.desert + 0.6 * place.high + 0.25 * flight, storm);
  setLayer(layers.wind, outside * 0.35 * windy * gust,
    250 + 300 * gust + 500 * place.desert + 700 * storm);
  setLayer(layers.howl, outside * 0.12 * Math.max(place.snow, storm) * gust * gust,
    450 + 500 * gust);
  const flowing = Math.max(0.5 * place.river, place.falls, 0.25 * place.lake);
  setLayer(layers.water, outside * 0.16 * flowing, 1300 - 700 * place.falls);
  setLayer(layers.rain, outside * 0.3 * rain);
  const eruption = volcano.userData.eruptionLeft > 0 ? smoothstep(1800, 200, place.toVolcano) : 0;
  setLayer(layers.rumble, Math.max(0.2 * place.volcano, 0.55 * eruption) * (outside + 0.4));
}

/** The motor, while she flies. */
function playEngine() {
  const { level, tones, filter, blades } = audio.engine;
  const now = audio.context.currentTime;
  const { plane } = player;
  level.gain.setTargetAtTime(plane === null ? 0 : 0.031 + 0.042 * plane.gas, now, 0.3);
  if (plane === null) {
    return;
  }
  const pitch = 45 + 45 * plane.gas + plane.speed;
  for (const { tone, ratio } of tones) {
    tone.frequency.setTargetAtTime(pitch * ratio, now, 0.2);
  }
  filter.frequency.setTargetAtTime(250 + 6 * pitch, now, 0.2);
  // So many beats a second the propeller rattles: faster with more gas
  blades.frequency.setTargetAtTime(11 + 11 * plane.gas + plane.speed / 10, now, 0.3);
}

function birdSong(out, now) {
  const pitch = randomIn([2500, 4500]);
  const notes = 2 + Math.floor(soundRandom() * 4);
  for (let k = 0; k < notes; k += 1) {
    const from = pitch * randomIn([0.85, 1.2]);
    playTone(out, now + k * 0.13, { from, to: from * randomIn([0.8, 1.3]), length: 0.09,
      volume: 0.5 });
  }
}

function grasshopper(out, now) {
  for (let k = 0; k < 6; k += 1) {
    playNoise(out, now + k * 0.07, { from: 6500, q: 8, length: 0.04, volume: 1.5 });
  }
}

function jungleBird(out, now) {
  if (soundRandom() < 0.5) {
    // A long call that falls, again and again
    for (let k = 0; k < 3; k += 1) {
      playTone(out, now + k * 0.4, { from: 1900, to: 800, length: 0.3, volume: 0.5,
        wave: 'triangle' });
    }
    return;
  }
  for (let k = 0; k < 2; k += 1) {
    playTone(out, now + k * 0.5, { from: 700, to: 1700, length: 0.35, volume: 0.6 });
  }
}

function frog(out, now) {
  const pitch = randomIn([180, 320]);
  for (let k = 0; k < 2; k += 1) {
    for (let pulse = 0; pulse < 5; pulse += 1) {
      playTone(out, now + k * 0.3 + pulse * 0.025, { from: pitch * 3, to: pitch * 2.4,
        length: 0.02, volume: 0.5, wave: 'square', attack: 0.004 });
    }
  }
}

function cricket(out, now) {
  const pitch = randomIn([4200, 4800]);
  for (let k = 0; k < 4; k += 1) {
    playTone(out, now + k * 0.055, { from: pitch, length: 0.035, volume: 0.35, attack: 0.008 });
  }
}

function owl(out, now) {
  playTone(out, now, { from: 390, to: 360, length: 0.45, volume: 0.6, attack: 0.1 });
  playTone(out, now + 0.7, { from: 390, to: 330, length: 0.8, volume: 0.6, attack: 0.15 });
}

function gull(out, now) {
  for (let k = 0; k < 3; k += 1) {
    playTone(out, now + k * 0.35, { from: 1500, to: 850, length: 0.28, volume: 0.25,
      wave: 'sawtooth', attack: 0.05 });
  }
}

function raven(out, now) {
  for (let k = 0; k < 2; k += 1) {
    playNoise(out, now + k * 0.4, { from: 1100, to: 800, q: 5, length: 0.28, volume: 1 });
    playTone(out, now + k * 0.4, { from: 420, to: 330, length: 0.25, volume: 0.3,
      wave: 'sawtooth' });
  }
}

function drip(out, now) {
  const pitch = randomIn([900, 1900]);
  playTone(out, now, { from: pitch, to: pitch * 1.6, length: 0.09, volume: 0.45, attack: 0.004 });
}

function bubbles(out, now) {
  const count = 3 + Math.floor(soundRandom() * 5);
  for (let k = 0; k < count; k += 1) {
    const pitch = randomIn([250, 700]);
    playTone(out, now + k * randomIn([0.05, 0.12]), { from: pitch, to: pitch * 2.2, length: 0.07,
      volume: 0.5, attack: 0.01 });
  }
}

/** A deep sound of two tones that beat against each other, as in a tomb. */
function ghost(out, now) {
  const pitch = randomIn([70, 110]);
  for (const detune of [1, 1.03]) {
    playTone(out, now, { from: pitch * detune, to: pitch * detune * 0.9, length: 4, volume: 0.5,
      attack: 1.5 });
  }
}

/** A pop of the lava near the crater. */
function lavaPop(out, now) {
  playTone(out, now, { from: randomIn([70, 140]), to: 40, length: 0.2, volume: 0.9 });
  playNoise(out, now, { from: 900, to: 300, length: 0.15, volume: 0.4 });
}

/** A stroke of her arm while she swims. */
function swimStroke(out, now) {
  playNoise(out, now, { from: 1100, to: 500, q: 2, length: 0.35, volume: 0.8, attack: 0.1 });
}

/** A single sound somewhere around her, not too loud. */
function playSomewhere(sound, volume) {
  sound(makeSpot(volume, randomIn([-0.8, 0.8])), audio.context.currentTime + 0.05);
}

/** The single sounds: birds, frogs, crickets, drops and so on, each now and then. */
function playEvents(place) {
  if (place.under > 0.5) {
    if (isDue('bubbles', 0.4, 2)) {
      playSomewhere(bubbles, 0.3);
    }
    return;
  }
  if (player.isSwimming && player.speed > 0.5 && isDue('stroke', 0.7, 0.9)) {
    playSomewhere(swimStroke, 0.35);
  }
  if (place.cave !== null) {
    if (place.cave.isTomb && isDue('ghost', 5, 12)) {
      playSomewhere(ghost, 0.15);
    } else if (!place.cave.isTomb && isDue('drip', 0.5, 2.5)) {
      playSomewhere(drip, 0.5);
    }
    return;
  }
  if (place.night < 0.5) {
    playDayEvents(place);
  } else {
    playNightEvents(place);
  }
  const froggy = Math.max(place.jungle, 0.7 * place.lake);        // in the jungle and at the lakes
  if (froggy > 0.4 && isDue('frog', 1.5, 5)) {
    playSomewhere(frog, 0.25 * froggy);
  }
  if (place.toVolcano < 200 && isDue('lava', 0.3, 1.4)) {
    playSomewhere(lavaPop, 0.35);
  }
}

function playDayEvents(place) {
  if (weather.userData.wetness > 0.4 || landStorm.here > 0.3) {
    return;                             // in bad weather the birds are quiet
  }
  if (place.jungle > 0.5) {
    if (isDue('jungleBird', 2, 6)) {
      playSomewhere(jungleBird, 0.3);
    }
  } else if (place.forest > 0.4) {
    if (isDue('bird', 1, 4)) {
      playSomewhere(birdSong, 0.3);
    }
  } else if (place.meadow) {
    if (isDue('grasshopper', 1.5, 5)) {
      playSomewhere(grasshopper, 0.25);
    }
    if (isDue('meadowBird', 5, 12)) {
      playSomewhere(birdSong, 0.2);
    }
  }
  if (place.sea > 0.3 && isDue('gull', 6, 16)) {
    playSomewhere(gull, 0.4 * place.sea);
  }
  if (place.high > 0.6 && isDue('raven', 9, 22)) {
    playSomewhere(raven, 0.35);
  }
}

function playNightEvents(place) {
  const isMild = place.snow < 0.3 && place.high < 0.7;
  if (isMild && isDue('cricket', 0.6, 1.6)) {
    playSomewhere(cricket, place.desert > 0.5 ? 0.12 : 0.22);
  }
  if ((place.forest > 0.4 || place.jungle > 0.4) && isDue('owl', 9, 22)) {
    playSomewhere(owl, 0.25);
  }
}


// ----- What she does -----

/** She jumps: a quick tone upward and some air. */
function playJump() {
  if (!isSoundOn()) {
    return;
  }
  const now = audio.context.currentTime;
  const out = makeSpot(0.8);
  playTone(out, now, { from: 230, to: 520, length: 0.17, volume: 0.8, wave: 'triangle',
    attack: 0.01 });
  playNoise(out, now, { from: 400, to: 1400, length: 0.2, volume: 0.3, attack: 0.06 });
}

/** She gets into the water: a splash, much louder if she jumped or fell into it. */
function playSplash(isFromAbove) {
  if (!isSoundOn() || !isDue('splash', 0.8, 0.8)) {
    return;
  }
  const now = audio.context.currentTime;
  const out = makeSpot(isFromAbove ? 1 : 0.45);
  playNoise(out, now, { type: 'lowpass', from: 3000, to: 300, length: isFromAbove ? 0.7 : 0.4,
    volume: 1, attack: 0.01 });
  // Drops that fall back
  playNoise(out, now + 0.1, { type: 'highpass', from: 2500, length: 0.5, volume: 0.25,
    attack: 0.1 });
  for (let k = 0; k < 5; k += 1) {
    const pitch = randomIn([500, 1400]);
    playTone(out, now + randomIn([0.15, 0.6]), { from: pitch, to: pitch * 1.8, length: 0.06,
      volume: 0.2 });
  }
}

/** The notes of the fanfare: [when, how long, pitches]. */
const FANFARE = [[0, 0.14, [523]], [0.15, 0.14, [659]], [0.3, 0.14, [784]],
  [0.45, 0.9, [1047, 784, 523]]];

/** She takes a sword: a little fanfare, three short notes up and a long chord. */
function playFanfare() {
  if (!isSoundOn()) {
    return;
  }
  const now = audio.context.currentTime + 0.05;
  const brass = makeFilter('lowpass', 2600);
  brass.connect(makeSpot(0.45));
  for (const [when, length, pitches] of FANFARE) {
    for (const pitch of pitches) {
      playTone(brass, now + when, { from: pitch, length, volume: 0.4, wave: 'sawtooth',
        hold: length * 0.6 });
    }
  }
}


// ----- The frame by frame work -----

/** Thunder, a moment after a flash: the farther away, the later, deeper and quieter. */
function playThunder(distance) {
  if (!isSoundOn()) {
    return;
  }
  const start = audio.context.currentTime + distance / 340;
  const near = 1 / (1 + distance / 250);
  const out = makeSpot(near, randomIn([-0.5, 0.5]));
  playNoise(out, start, { type: 'lowpass', from: 300 + 1500 * near, to: 60, length: 3.5,
    volume: 1.4, attack: 0.05, isSoft: true });
  if (distance < 200) {
    playNoise(out, start, { type: 'highpass', from: 1200, to: 600, length: 0.25, volume: 0.5 });
  }
}

/** For every picture: the sounds go with her through the island. */
function moveSounds() {
  if (!isSoundOn()) {
    return;
  }
  const time = audio.context.currentTime;
  if (time >= audio.nextLook) {
    audio.nextLook = time + LOOK_EVERY;
    audio.place = describePlace();
    playLayers(audio.place, time);
    playEngine();
    // Under water everything sounds dull
    audio.muffle.frequency.setTargetAtTime(view.under > 0.5 ? 700 : 20000, time, 0.1);
  }
  playEvents(audio.place);
  moveVoices(time);                                                          // see voices.js
}
