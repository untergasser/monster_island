/*
 * The game: builds the island, starts after the introduction and draws about 60 pictures per
 * second. The island is in island.js, world.js and water.js, the player in player.js.
 */
'use strict';

const byId = (id) => document.getElementById(id);

const renderer = new THREE.WebGLRenderer({
  canvas: byId('view'), antialias: true, powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#cfe7f2', 0.00105);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 6000);

// Light: sky and sun outside, a lantern in the caves
const skyLight = new THREE.HemisphereLight('#e6f4ff', '#7fae5e', 1.5);
const sunLight = new THREE.DirectionalLight('#fff3d8', 2.2);
sunLight.position.set(400, 750, 300);
const lantern = new THREE.PointLight('#ffd9a0', 0, 32, 1);
scene.add(skyLight, sunLight, lantern);

measureGround();
const ground = buildGround();
const caves = buildCaves();
const water = buildWater(scene.fog);
const sky = buildSky(scene.fog);
const nests = buildNests();
const nature = buildNature();
const volcano = buildVolcano();
const pyramid = buildPyramid();
scene.add(ground, caves, water, sky, nests, nature, volcano, shots, weather, meatPieces, spears,
  webs, dandelions, shadows, stormGrains, buildRunway(), pyramid);
placePlayer(scene);
makeCreatures();
scatterMeat();
scatterDandelions();

const game = { isRunning: false, isPaused: false, time: 0, frame: 0, caveLight: 0, farSight: 0,
  lastCave: null, difficulty: 'medium' };       // or 'easy' or 'hard', see hitPlayer() in player.js

function fitToWindow() {
  const { innerWidth, innerHeight } = window;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (game.isPaused) {
    renderer.render(scene, camera);           // the new size has cleared the picture
  }
}
window.addEventListener('resize', fitToWindow);

const DAY_HAZE = new THREE.Color('#cfe7f2');
const DUSK_HAZE = new THREE.Color('#e8a37a');
const RAIN_HAZE = new THREE.Color('#7f8a93');
const NIGHT_HAZE = new THREE.Color('#0d1726');
const SUN_COLOR = new THREE.Color('#fff3d8');
const DUSK_COLOR = new THREE.Color('#ffb070');
const MOON_COLOR = new THREE.Color('#9fb4ff');
const SKY_COLOR = new THREE.Color('#e6f4ff');
const NIGHT_SKY_COLOR = new THREE.Color('#5a6fa8');
const SUN_PLACE = new THREE.Vector3(400, 750, 300);
const MOON_PLACE = new THREE.Vector3(-450, 600, -550);

/** Light, haze and sky: by day and at night, in rain and thunderstorms, and in the caves,
    where the sun goes out and the lantern shines. The weather is in weather.js. */
function lightTheWorld(seconds) {
  const data = weather.userData;
  const wanted = player.cave === null ? 0 : 1;
  game.caveLight = lerp(game.caveLight, wanted, Math.min(1, seconds * 2.5));
  const night = 1 - data.daylight;
  // The haze: light blue, reddish at dusk, grey in the rain, dark blue at night
  scene.fog.color.copy(DAY_HAZE).lerp(DUSK_HAZE, data.dusk * 0.5)
    .lerp(RAIN_HAZE, data.clouds * 0.85).lerp(NIGHT_HAZE, night);
  // From the airplane one sees farther, the higher the more
  const farSight = player.plane === null ? 0 : smoothstep(40, 350, player.y);
  game.farSight = lerp(game.farSight, farSight, Math.min(1, seconds * 1.5));
  scene.fog.density = lerp(0.00105, 0.0018, data.clouds) * (1 - 0.5 * game.farSight);
  hazeInStorm(scene.fog, data.daylight);                // see storms.js
  hazeUnderWater(scene.fog, data.daylight);             // see dive.js
  // The sun by day and the moon at night are the same light
  sunLight.color.copy(SUN_COLOR).lerp(DUSK_COLOR, data.dusk).lerp(MOON_COLOR, night);
  sunLight.position.copy(night > 0.5 ? MOON_PLACE : SUN_PLACE);
  const outside = lerp(2.2, 0.45, night) * (1 - 0.55 * data.clouds - 0.2 * data.darkness)
    * (1 - 0.6 * landStorm.here);
  sunLight.intensity = outside * (1 - game.caveLight * 0.92);
  skyLight.color.copy(SKY_COLOR).lerp(NIGHT_SKY_COLOR, night);
  skyLight.intensity = (lerp(1.5, 0.5, night) * (1 - 0.3 * data.clouds) + 2.5 * data.flash)
    * (1 - game.caveLight * 0.75);
  // The trees throw shadows, less in the rain and at night
  shade.place.value.z = (1 - 0.6 * data.clouds) * (1 - 0.7 * night) * (1 - landStorm.here);
  // The lantern shines in caves, and a little outside at night
  lantern.intensity = 7 * game.caveLight + 4 * night * (1 - game.caveLight);
  // The light is a little in front of her and above her head
  lantern.position.set(player.x + Math.sin(player.heading) * 1.5, player.y + 3,
    player.z + Math.cos(player.heading) * 1.5);
  caveLantern.place.value.copy(lantern.position);
  caveLantern.strength.value = game.caveLight;
  // The sky and the water know about it too
  const skyUniforms = sky.material.uniforms;
  skyUniforms.horizon.value.copy(scene.fog.color).convertLinearToSRGB();
  skyUniforms.grey.value = Math.max(data.clouds * 0.9, landStorm.here);
  skyUniforms.flash.value = data.flash;
  skyUniforms.night.value = night;
  const waterUniforms = water.userData.uniforms;
  waterUniforms.fogColor.value.copy(scene.fog.color).convertLinearToSRGB();
  waterUniforms.fogDensity.value = scene.fog.density;
  waterUniforms.light.value = lerp(1, 0.2, night) * (1 - 0.3 * data.clouds) + 0.3 * data.flash;
  waterUniforms.sun.value.copy(night > 0.5 ? skyUniforms.moon.value : skyUniforms.sun.value);
  skyUniforms.drift.value = game.time * 0.0006;
  const name = player.cave === null ? null : player.cave.cave.name;
  if (name !== game.lastCave) {
    game.lastCave = name;
    showPlaceName(name);
  }
}

/** Shows a few words for a moment: the name of a cave when one goes in, or what to press. */
function showPlaceName(name) {
  const label = byId('place');
  label.classList.remove('shown');
  if (name !== null) {
    label.textContent = name;
    void label.offsetWidth;             // so that it fades from the beginning again
    label.classList.add('shown');
  }
}

/** What to press, in a few words: for keys, for a touch screen or for a game controller. */
function tellWhatToPress(forKeys, forTouch, forGamepad) {
  if (gamepad.isInUse) {
    showPlaceName(forGamepad);
    return;
  }
  const isTouch = document.body.classList.contains('touch');
  showPlaceName(isTouch ? forTouch : forKeys);
}

function showHearts() {
  const box = byId('hearts');
  if (box.childElementCount !== 5) {
    box.textContent = '';
    for (let k = 0; k < 5; k += 1) {
      box.append(document.createElement('i'));
    }
  }
  [...box.children].forEach((heart, k) => heart.classList.toggle('empty', k >= player.hearts));
}

/** The hearts shake when she is hit. */
function shakeHearts() {
  const box = byId('hearts');
  box.classList.remove('hit');
  void box.offsetWidth;                 // so that the shaking starts again from the beginning
  box.classList.add('hit');
}

function drawFrame(seconds) {
  const step = game.isRunning ? readCommand(seconds) : { forward: 0, right: 0,
    turnX: 0.03 * seconds, turnY: 0, zoom: 0, isRunning: false, wantsJump: false,
    isLooking: false, wayKeys: '' };
  if (game.isRunning) {
    if (step.wantsBehind) {
      swingBehind();
    }
    movePlayer(seconds, step, viewForWalking());
    moveStrike(game.time);
  }
  buildNextFineSkin();
  fireTime.value = game.time;
  clearShadows();
  animatePlayer(game.time);
  moveCreatures(seconds, game.time, game.frame);
  finishShadows();
  moveShots(seconds, game.time);
  moveSpears(seconds, game.time);
  moveMeat(seconds, game.time);
  takeSwords(game.time);
  moveDandelions(game.time);
  moveTorches(game.time);
  document.body.classList.toggle('has-meat', player.meat > 0);
  document.body.classList.toggle('has-sword', player.hasSword);
  document.body.classList.toggle('flying', player.plane !== null);
  document.body.classList.toggle('in-water', player.isSwimming);
  document.body.classList.toggle('inked', game.time < player.inkedUntil);
  moveVolcano(volcano, seconds, game.time);
  moveCamera(camera, seconds, step);
  shakeCamera(camera, volcano);
  moveWeather(seconds, game.time, camera.position);
  moveLandStorms(seconds, game.time, camera.position);
  drawBolts(seconds, camera.position);
  lightTheWorld(seconds);
  moveWater(water, game.time, camera.position);
  sky.position.copy(camera.position);
  updateGround(ground, camera.position);
  showCaves(caves, camera.position);
  moveNature(nature, seconds, camera.position, flightHeight() > GRASS_SEEN);
  moveSounds();
  if (game.frame % 6 === 0) {
    drawMap(creatureDots());
  }
  renderer.render(scene, camera);
}

let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  // Never backward: the first picture can have a time from before the island was built
  const seconds = clamp((now - lastTime) / 1000, 0, 0.1);
  lastTime = now;
  readGamepads();
  if (gamepad.fresh.size > 0) {
    wakeSound();                 // if the browser already allows it, see sounds.js
  }
  useGamepadMenus(seconds);
  if (game.isPaused) {
    readCommand(0);              // what is pressed or dragged during the pause does not count
    return;
  }
  game.time += seconds;
  game.frame += 1;
  drawFrame(seconds);
}

byId('start').addEventListener('click', () => {
  byId('intro').hidden = true;
  document.body.classList.remove('intro');
  game.isRunning = true;
});

/** The buttons of the introduction for how hard the game is: easy, medium and hard. */
const levelButtons = [...byId('levels').querySelectorAll('button')];

function chooseLevel(level) {
  game.difficulty = level;
  for (const button of levelButtons) {
    button.setAttribute('aria-pressed', button.dataset.level === level);
  }
}

/** One step to an easier game (-1) or to a harder one (1). */
function stepLevel(side) {
  const now = levelButtons.findIndex((button) => button.dataset.level === game.difficulty);
  const next = clamp(now + side, 0, levelButtons.length - 1);
  chooseLevel(levelButtons[next].dataset.level);
}

for (const button of levelButtons) {
  button.addEventListener('click', () => chooseLevel(button.dataset.level));
}

/** The map large or small, and drawn at once. */
function switchMap() {
  toggleMap();
  drawMap(creatureDots());
}
byId('map').addEventListener('click', switchMap);

/** The game stands still: time, monsters, weather and volcano. On top the pause, or the help
    page that explains the controls. On the start screen the help takes its place. */
function pauseGame(withHelp) {
  game.isPaused = true;
  byId('paused').hidden = false;
  if (!game.isRunning) {
    byId('intro').hidden = true;
  }
  byId('pausedTitle').textContent = withHelp ? 'Hilfe' : 'Pause';
  byId('helpText').hidden = !withHelp;
  byId('pauseHint').hidden = withHelp;
  byId('help').hidden = withHelp;
  const panel = byId('paused').firstElementChild;
  panel.classList.toggle('wide', withHelp);
  panel.scrollTop = 0;                                  // the help from its beginning
  byId('resume').textContent = game.isRunning ? 'Weiterspielen' : 'Zurück';
  byId('resume').focus({ preventScroll: true });
  restSound();                                          // see sounds.js
}

function resumeGame() {
  game.isPaused = false;
  byId('paused').hidden = true;
  if (!game.isRunning) {
    byId('intro').hidden = false;                       // back to the start screen
  }
  wakeSound();
}

/** P or Esc: pause and on again. H: the help, again H: on again. M: the map. T: sound off and
    on again. On the start screen there are only the help and the sound. */
function useGameKey(event) {
  // On the start screen P and Esc only close the help again
  const isForStart = event.code === 'KeyH' || event.code === 'KeyT' || game.isPaused;
  if (event.repeat || (!game.isRunning && !isForStart)) {
    return;
  }
  const isHelpShown = game.isPaused && !byId('helpText').hidden;
  if (event.code === 'KeyP' || event.code === 'Escape') {
    if (game.isPaused) {
      resumeGame();
    } else {
      pauseGame(false);
    }
  } else if (event.code === 'KeyH') {
    if (isHelpShown) {
      resumeGame();
    } else {
      pauseGame(true);
    }
  } else if (event.code === 'KeyM' && !game.isPaused) {
    switchMap();
  } else if (event.code === 'KeyT') {
    toggleSound();
    if (!game.isPaused) {
      showPlaceName(audio.isOff ? 'Ton aus' : 'Ton an');
    }
  }
}
window.addEventListener('keydown', useGameKey);
byId('pause').addEventListener('click', () => pauseGame(false));
byId('resume').addEventListener('click', resumeGame);
byId('help').addEventListener('click', () => pauseGame(true));
byId('startHelp').addEventListener('click', () => pauseGame(true));
byId('sound').addEventListener('click', toggleSound);
listenForSound();                                               // see sounds.js

listenToControls(byId('view'));
listenToGamepads();
fitToWindow();
showHearts();
drawMap(creatureDots());
requestAnimationFrame(loop);
byId('start').textContent = 'Los geht’s!';
byId('start').disabled = false;
