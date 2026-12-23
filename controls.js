/*
 * Keys, mouse and fingers become one command for the player and the camera.
 * Computer: W A S D to walk, Shift to run, space to jump, E or a click to strike with the sword,
 * F to throw meat. Looking around: drag with the mouse or use the arrow keys; the mouse wheel
 * brings the camera closer, quite close one sees through her eyes. Touch: the left half of the
 * screen is a stick for walking, dragging on the right half turns the view, two fingers there
 * zoom, a button jumps, others strike with the sword and throw meat. In the airplane W and S or
 * the stick give more and less gas, space and shift or two buttons fly higher and lower, and E or
 * the strike button fires. What is pressed on a game controller comes from gamepad.js, there the
 * airplane is steered in another way.
 * Walking counts from the view at the moment a key or the stick is pressed (see wantedHeading()
 * in player.js), so one can look around in every direction while she keeps her way.
 */
'use strict';

const STICK_RADIUS = 55;      // pixels: pushed this far, she walks at full speed
const KEY_TURN = 1.9;         // radians per second, with the arrow keys
const KEY_TILT = 1.1;
const CLICK_TIME = 300;       // milliseconds: a longer press with the mouse is no click
const CLICK_WAY = 6;          // pixels: moved farther it is a drag, which turns the view

const keysDown = new Set();
const command = {
  wantsJump: false, wantsBoard: false, wantsThrow: false, wantsStrike: false, wantsDive: false,
  turnX: 0, turnY: 0, zoom: 0,
};
const buttonsDown = new Set();  // the buttons on the touch screen that are being pressed
let pressed = null;             // where and when the mouse was pressed: { x, y, time }
const stick = { pointer: null, startX: 0, startY: 0, x: 0, y: 0, touches: 0 };
let walkPresses = 0;            // how often a key for walking was pressed, see readCommand()
const lookers = new Map();      // fingers or the mouse that turn the camera: last x and y

const WALK_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const LOOK_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

function listenToControls(canvas) {
  window.addEventListener('keydown', (event) => {
    keysDown.add(event.code);
    if (WALK_KEYS.includes(event.code) && !event.repeat) {
      walkPresses += 1;
    }
    if (event.code === 'Space') {
      command.wantsJump = true;
      command.wantsBoard ||= !event.repeat;       // on or off the T-Rex, a boat, the airplane
      event.preventDefault();
    }
    if (event.code.startsWith('Shift') && !event.repeat) {
      command.wantsDive = true;                   // where she swims, see dive.js
    }
    if (event.code === 'KeyF' && !event.repeat) {
      command.wantsThrow = true;                  // a leg of meat for the T-Rex
    }
    if (event.code === 'KeyE' && !event.repeat) {
      command.wantsStrike = true;                 // with her sword
    }
    if (LOOK_KEYS.includes(event.code)) {
      event.preventDefault();             // the arrow keys must not scroll the page
    }
  });
  window.addEventListener('keyup', (event) => keysDown.delete(event.code));
  window.addEventListener('blur', () => {
    keysDown.clear();
    buttonsDown.clear();
  });

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    const isTouch = event.pointerType !== 'mouse';
    if (isTouch) {
      document.body.classList.add('touch');
    } else {
      pressed = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    }
    if (isTouch && event.clientX < window.innerWidth / 2 && stick.pointer === null) {
      Object.assign(stick, { pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
        x: event.clientX, y: event.clientY, touches: stick.touches + 1 });
      showStick();
    } else {
      lookers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId === stick.pointer) {
      stick.x = event.clientX;
      stick.y = event.clientY;
      showStick();
      return;
    }
    const last = lookers.get(event.pointerId);
    if (last === undefined) {
      return;
    }
    if (lookers.size === 2) {
      // Two fingers: closer together zooms in
      const [a, b] = [...lookers.values()];
      const before = Math.hypot(a.x - b.x, a.y - b.y);
      last.x = event.clientX;
      last.y = event.clientY;
      const after = Math.hypot(a.x - b.x, a.y - b.y);
      command.zoom += Math.log(Math.max(1, before) / Math.max(1, after));
      return;
    }
    command.turnX += (event.clientX - last.x) * 0.006;
    command.turnY += (event.clientY - last.y) * 0.004;
    last.x = event.clientX;
    last.y = event.clientY;
  });
  const release = (event) => {
    if (event.pointerId === stick.pointer) {
      stick.pointer = null;
      showStick();
    }
    lookers.delete(event.pointerId);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'mouse' || pressed === null) {
      return;
    }
    const way = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y);
    if (way < CLICK_WAY && event.timeStamp - pressed.time < CLICK_TIME) {
      command.wantsStrike = true;
    }
    pressed = null;
  });
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (event) => {
    command.zoom += Math.sign(event.deltaY) * 0.12;
    event.preventDefault();
  }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  for (const [id, ...wishes] of [['jump', 'wantsJump', 'wantsBoard'], ['throw', 'wantsThrow'],
    ['strike', 'wantsStrike'], ['sink', 'wantsDive']]) {
    const button = document.getElementById(id);
    button.addEventListener('pointerdown', (event) => {
      buttonsDown.add(id);
      for (const wish of wishes) {
        command[wish] = true;
      }
      event.preventDefault();
    });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) {
      button.addEventListener(end, () => buttonsDown.delete(id));
    }
  }
}

/** The ring of the stick and its knob, where the finger is. */
function showStick() {
  const ring = document.getElementById('stick');
  if (stick.pointer === null) {
    ring.hidden = true;
    return;
  }
  ring.hidden = false;
  ring.style.left = stick.startX + 'px';
  ring.style.top = stick.startY + 'px';
  const dx = stick.x - stick.startX;
  const dy = stick.y - stick.startY;
  const length = Math.hypot(dx, dy);
  const share = length > STICK_RADIUS ? STICK_RADIUS / length : 1;
  const knob = ring.firstElementChild;
  knob.style.transform = `translate(${dx * share}px, ${dy * share}px)`;
}

/** What to do now. Turning, zooming and jumping count only once. wayKeys names the keys or the
    touch of the stick that steer her: when it changes, her way counts from the view anew.
    isLooking: the view is being turned by hand just now. wantsBehind: the camera should swing
    behind her. In the airplane and under water forward is the gas, and lifts says from -1 to 1
    where the nose should go: down or up. */
function readCommand(seconds) {
  const isDown = (...codes) => codes.some((code) => keysDown.has(code));
  let forward = (isDown('KeyW') ? 1 : 0) - (isDown('KeyS') ? 1 : 0);
  let right = (isDown('KeyD') ? 1 : 0) - (isDown('KeyA') ? 1 : 0);
  let isRunning = isDown('ShiftLeft', 'ShiftRight');
  let wayKeys = `${walkPresses} ${WALK_KEYS.filter((code) => keysDown.has(code)).join(' ')}`;
  if (stick.pointer !== null) {
    const dx = (stick.x - stick.startX) / STICK_RADIUS;
    const dy = (stick.y - stick.startY) / STICK_RADIUS;
    const length = Math.hypot(dx, dy);
    forward = -dy / Math.max(1, length);
    right = dx / Math.max(1, length);
    isRunning = length > 1.15;            // pushed far beyond the ring
    wayKeys = `stick ${stick.touches}`;
  }
  const isRising = isDown('Space') || buttonsDown.has('jump');
  const isSinking = isDown('ShiftLeft', 'ShiftRight') || buttonsDown.has('sink');
  let lifts = (isRising ? 1 : 0) - (isSinking ? 1 : 0);
  const { held, fresh } = gamepad;
  const isFlying = player.plane !== null;
  if (isSteering()) {
    const wanted = flyWithGamepad();
    forward = clamp(forward + wanted.gas, -1, 1);
    right = clamp(right + gamepad.right, -1, 1);
    lifts = clamp(lifts + wanted.lifts, -1, 1);
  } else if (gamepad.forward !== 0 || gamepad.right !== 0) {
    ({ forward, right } = gamepad);
    wayKeys = `controller ${gamepad.wayKeys}`;
  }
  // The arrow keys turn the view
  const turnKeys = (isDown('ArrowRight') ? 1 : 0) - (isDown('ArrowLeft') ? 1 : 0);
  const tiltKeys = (isDown('ArrowDown') ? 1 : 0) - (isDown('ArrowUp') ? 1 : 0);
  const isLooking = lookers.size > 0 || isDown(...LOOK_KEYS) || held.has('look')
    || gamepad.turn !== 0 || gamepad.tilt !== 0;
  const result = { forward, right, lifts, wayKeys, isLooking, wantsBehind: gamepad.wantsBehind,
    isRunning: isRunning || held.has('run') || held.has('gas'),
    isFiring: isDown('KeyE') || buttonsDown.has('strike') || held.has('strike')
      || command.wantsStrike,
    wantsJump: command.wantsJump || fresh.has('jump'),
    wantsBoard: command.wantsBoard || fresh.has(isFlying ? 'throw' : 'jump'),
    wantsThrow: command.wantsThrow || fresh.has('throw'),
    wantsStrike: command.wantsStrike || fresh.has('strike'),
    wantsDive: command.wantsDive || fresh.has('run'),
    turnX: command.turnX + (turnKeys + gamepad.turn) * KEY_TURN * seconds,
    turnY: command.turnY + (tiltKeys + gamepad.tilt) * KEY_TILT * seconds, zoom: command.zoom };
  command.turnX = 0;
  command.turnY = 0;
  command.zoom = 0;
  command.wantsJump = false;
  command.wantsBoard = false;
  command.wantsThrow = false;
  command.wantsStrike = false;
  command.wantsDive = false;
  return result;
}
