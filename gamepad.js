/*
 * Game controllers. The browser tells of a controller only after one of its buttons was pressed.
 * The cross or the left stick walks. The four round buttons do the same on every controller, no
 * matter what is printed on them: the lower one jumps (like space), the left one runs (shift), the
 * right one strikes with the sword (E) and the upper one throws meat (F). On small controllers they
 * are called B, Y, A and X. The right stick and the shoulder buttons turn the view. A small one has
 * no right stick: there the cross turns the view while R is held, and L puts the camera behind her.
 * Start is the pause, Select shows the map. The airplane is steered as with the stick of a real
 * one: forward the nose goes down, back it goes up, to the side it flies a curve. There the lower
 * button gives gas, the left one takes it away, the right one fires, and with the upper one she
 * gets out. controls.js puts all this together with the keys, the mouse and the fingers.
 */
'use strict';

const STICK_REST = 0.25;      // a stick pushed less than this stands still
const STICK_FULL = 0.9;       // and from here on she walks at full speed
const PAD_SCROLL = 600;       // pixels per second: long texts move with the cross or the stick
const PRESS_TOGETHER = 0.2;   // seconds: fingers do not press or let go more exactly than this

/** Which button does what, by their numbers. standard: the order in which the browser puts the
    buttons of controllers that it knows (Xbox, PlayStation, Switch). The others are simple ones for
    USB, which count the round buttons from the top to the right. The small ones have a cross but no
    sticks, and only one shoulder button on each side: the right one is number 5 or 6. Tried out
    with a small one of Sertronics (0810:e501): X 0, A 1, B 2, Y 3, L 4, R 5, Select 8, Start 9. */
const PAD_BUTTONS = {
  standard: { jump: [0], strike: [1], run: [2], throw: [3], lookLeft: [4], lookRight: [5],
    brake: [6], gas: [7], map: [8], pause: [9], up: [12], down: [13], left: [14], right: [15] },
  large: { throw: [0], strike: [1], jump: [2], run: [3], lookLeft: [4], lookRight: [5],
    brake: [6], gas: [7], map: [8], pause: [9] },
  small: { throw: [0], strike: [1], jump: [2], run: [3], behind: [4], look: [5, 6, 7], map: [8],
    pause: [9] },
};

/** What is pressed on the controllers in this picture. held: all names of PAD_BUTTONS whose button
    is down, fresh: those that were not down in the last picture. forward and right, turn and tilt:
    from -1 to 1. wantsBehind: the camera should swing behind her. wayKeys: see readCommand() in
    controls.js. isInUse: the last thing that was pressed was on a controller, not a key or the
    screen. jumpButton, strikeButton, throwButton, runButton: their names in hints. */
const gamepad = {
  held: new Set(), fresh: new Set(), forward: 0, right: 0, turn: 0, tilt: 0, wantsBehind: false,
  wayKeys: '', pushes: 0, isInUse: false, jumpButton: '', strikeButton: '', throwButton: '',
  runButton: '', menuSide: 0,             // to which side the cross was pushed in the introduction
};

/** For looking around with R and the cross, see lookWithCross(). push: where the cross is pushed,
    '' if nowhere, and since when. isOn: this push is for the view, not for walking. heldAt: when R
    was held last. hasTurned: the view was turned since R is held. way: how she walked before. */
const crossLook = {
  push: '', since: 0, isOn: false, heldAt: 0, hasTurned: false,
  way: { forward: 0, right: 0, wayKeys: '' },
};

/** Where a stick is pushed: [to the right, down]. Near its middle it is at rest. */
function readStick(x = 0, y = 0) {
  const length = Math.hypot(x, y);
  if (length < STICK_REST) {
    return [0, 0];
  }
  const strength = clamp((length - STICK_REST) / (STICK_FULL - STICK_REST), 0, 1);
  return [(x / length) * strength, (y / length) * strength];
}

function kindOfGamepad(controller) {
  if (controller.mapping === 'standard') {
    return 'standard';
  }
  return controller.buttons.length > 10 ? 'large' : 'small';
}

/** Adds what is pressed on one controller. */
function addGamepad(controller) {
  const { held } = gamepad;
  const kind = kindOfGamepad(controller);
  for (const [name, numbers] of Object.entries(PAD_BUTTONS[kind])) {
    if (numbers.some((number) => controller.buttons[number]?.pressed)) {
      held.add(name);
    }
  }
  const isDown = (name) => (held.has(name) ? 1 : 0);
  const [x, y] = readStick(controller.axes[0], controller.axes[1]);
  const crossX = isDown('right') - isDown('left');
  const crossY = isDown('down') - isDown('up');
  if (x !== 0 || y !== 0 || crossX !== 0 || crossY !== 0) {
    gamepad.right = clamp(x + crossX, -1, 1);
    gamepad.forward = -clamp(y + crossY, -1, 1);
    // A cross is like four keys. A stick keeps the view from which it was pushed first
    const isCross = kind === 'small' || (x === 0 && y === 0);
    gamepad.wayKeys = isCross ? `cross ${Math.round(gamepad.right)} ${Math.round(gamepad.forward)}`
      : `stick ${gamepad.pushes}`;
  }
  // Only of controllers that the browser knows it is sure where the right stick is
  const [lookX, lookY] = kind === 'standard' ? readStick(controller.axes[2], controller.axes[3])
    : [0, 0];
  gamepad.turn = clamp(gamepad.turn + lookX + isDown('lookRight') - isDown('lookLeft'), -1, 1);
  gamepad.tilt = clamp(gamepad.tilt + lookY, -1, 1);
}

/** On a small controller the cross turns the view while R is held. Meanwhile she goes on as before,
    and the airplane flies straight on. Two fingers are never quite at the same time: the cross may
    be pushed a little before R, and let go a little after it. */
function lookWithCross() {
  const { held, fresh, forward, right, wayKeys } = gamepad;
  const isHeld = held.has('look');
  const push = forward === 0 && right === 0 ? '' : wayKeys;
  const isNew = push !== crossLook.push;
  if (isNew) {
    Object.assign(crossLook, { push, since: game.time });
  }
  const isShort = game.time - crossLook.since < PRESS_TOGETHER;
  if (isHeld) {
    crossLook.heldAt = game.time;
    // She was walking already when R was pressed: then the view waits for the next push
    crossLook.isOn ||= isNew || (isShort && push !== '');
  } else if (isNew || push === '' || game.time - crossLook.heldAt > PRESS_TOGETHER) {
    crossLook.isOn = false;
  }

  if (crossLook.isOn) {
    Object.assign(gamepad, isSteering() ? { forward: 0, right: 0 } : crossLook.way);
    if (isHeld) {
      Object.assign(gamepad, { turn: right, tilt: -forward });
      crossLook.hasTurned ||= push !== '';
    }
  } else if (!isHeld && (push === '' || !isShort)) {
    crossLook.way = { forward, right, wayKeys };
  }
  gamepad.wantsBehind = fresh.has('behind') || (crossLook.hasTurned && !isHeld);
  crossLook.hasTurned &&= isHeld;
}

/** For every picture: asks all controllers what is pressed. */
function readGamepads() {
  const before = gamepad.held;
  const wasPushed = gamepad.forward !== 0 || gamepad.right !== 0;
  gamepad.pushes += wasPushed ? 0 : 1;
  Object.assign(gamepad, { held: new Set(), forward: 0, right: 0, turn: 0, tilt: 0,
    wantsBehind: false });
  for (const controller of navigator.getGamepads?.() ?? []) {
    if (controller) {
      addGamepad(controller);
    }
  }
  gamepad.fresh = new Set([...gamepad.held].filter((name) => !before.has(name)));
  if (gamepad.held.size > 0 || gamepad.forward !== 0 || gamepad.right !== 0) {
    gamepad.isInUse = true;
  }
  if (game.isRunning && !game.isPaused) {
    lookWithCross();                  // else the cross moves a long text
  }
}

/** The buttons for the introduction, the pause, the help and the map. What was used here does not
    move her any more. */
function useGamepadMenus(seconds) {
  const { fresh } = gamepad;
  if (!game.isRunning && !game.isPaused) {                    // the start screen, without the help
    byId('intro').scrollTop -= gamepad.forward * PAD_SCROLL * seconds;
    // Pushed to the left or right: an easier or a harder game, once for every push
    const side = Math.sign(Math.round(gamepad.right));
    if (side !== 0 && side !== gamepad.menuSide) {
      stepLevel(side);                                  // see game.js
    }
    gamepad.menuSide = side;
    if (fresh.has('jump') || fresh.has('pause')) {
      byId('start').click();
      fresh.clear();
    } else if (fresh.has('throw')) {
      pauseGame(true);                                        // the help, see game.js
      fresh.clear();
    }
    return;
  }
  if (fresh.has('map') && !game.isPaused) {
    switchMap();
  }
  if (!game.isPaused) {
    if (fresh.has('pause')) {
      pauseGame(false);
      fresh.clear();
    }
    return;
  }
  byId('paused').firstElementChild.scrollTop -= gamepad.forward * PAD_SCROLL * seconds;
  if (fresh.has('pause') || fresh.has('jump')) {
    resumeGame();
  } else if (fresh.has('throw')) {
    pauseGame(true);
  } else if (fresh.has('strike')) {
    toggleSound();                                                            // see sounds.js
  }
  fresh.clear();
}

/** The introduction and the help tell what the buttons of this controller do, see style.css. */
function explainGamepad(controller) {
  const isSmall = kindOfGamepad(controller) === 'small';
  document.body.classList.toggle('has-gamepad', !isSmall);
  document.body.classList.toggle('has-small-gamepad', isSmall);
  gamepad.jumpButton = isSmall ? 'B' : 'Unterer Knopf';
  gamepad.strikeButton = isSmall ? 'A' : 'Rechter Knopf';
  gamepad.throwButton = isSmall ? 'X' : 'Oberer Knopf';
  gamepad.runButton = isSmall ? 'Y' : 'Linker Knopf';
}

/** What the controllers want in the airplane and under water, each from -1 to 1. gas: more or less.
    lifts: the nose up or down. */
function flyWithGamepad() {
  const isDown = (...names) => (names.some((name) => gamepad.held.has(name)) ? 1 : 0);
  return { gas: isDown('jump', 'gas') - isDown('run', 'brake'), lifts: -gamepad.forward };
}

/** The browser has found a controller, or its plug was pulled out: then the game waits. */
function listenToGamepads() {
  window.addEventListener('gamepadconnected', (event) => {
    explainGamepad(event.gamepad);
    if (game.isRunning) {
      showPlaceName('Controller erkannt');
    }
  });
  window.addEventListener('gamepaddisconnected', () => {
    document.body.classList.remove('has-gamepad', 'has-small-gamepad');
    if (game.isRunning && gamepad.isInUse && !game.isPaused) {
      showPlaceName('Der Controller ist weg');
      pauseGame(false);
    }
  });
  // From now on hints are for keys or fingers again, see tellWhatToPress() in game.js
  for (const type of ['keydown', 'pointerdown']) {
    window.addEventListener(type, () => { gamepad.isInUse = false; });
  }
}
