/*
 * Keys, mouse and fingers become one command for the player and the camera.
 * Computer: W A S D to walk, Shift to run, space to jump, F to throw meat. Looking around: drag
 * with the mouse or use the arrow keys; the mouse wheel brings the camera closer, quite close one
 * sees through her eyes. Touch: the left half of the screen is a stick for walking, dragging on
 * the right half turns the view, two fingers there zoom, a button jumps, another throws meat.
 * Walking counts from the view at the moment a key or the stick is pressed (see wantedHeading()
 * in player.js), so one can look around in every direction while she keeps her way.
 */
'use strict';

const STICK_RADIUS = 55;      // pixels: pushed this far, she walks at full speed
const KEY_TURN = 1.9;         // radians per second, with the arrow keys
const KEY_TILT = 1.1;

const keysDown = new Set();
const command = {
  forward: 0, right: 0, isRunning: false, wantsJump: false, wantsThrow: false, turnX: 0,
  turnY: 0, zoom: 0,
};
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
      event.preventDefault();
    }
    if (event.code === 'KeyF' && !event.repeat) {
      command.wantsThrow = true;                  // a leg of meat for the T-Rex
    }
    if (LOOK_KEYS.includes(event.code)) {
      event.preventDefault();             // the arrow keys must not scroll the page
    }
  });
  window.addEventListener('keyup', (event) => keysDown.delete(event.code));
  window.addEventListener('blur', () => keysDown.clear());

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    const isTouch = event.pointerType !== 'mouse';
    if (isTouch) {
      document.body.classList.add('touch');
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
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (event) => {
    command.zoom += Math.sign(event.deltaY) * 0.12;
    event.preventDefault();
  }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  const jump = document.getElementById('jump');
  jump.addEventListener('pointerdown', (event) => {
    command.wantsJump = true;
    event.preventDefault();
  });
  const meat = document.getElementById('throw');
  meat.addEventListener('pointerdown', (event) => {
    command.wantsThrow = true;
    event.preventDefault();
  });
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
    isLooking: the view is being turned by hand just now. */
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
  // The arrow keys turn the view
  const turnKeys = (isDown('ArrowRight') ? 1 : 0) - (isDown('ArrowLeft') ? 1 : 0);
  const tiltKeys = (isDown('ArrowDown') ? 1 : 0) - (isDown('ArrowUp') ? 1 : 0);
  const isLooking = lookers.size > 0 || isDown(...LOOK_KEYS);
  const result = { ...command, forward, right, isRunning, wayKeys, isLooking,
    turnX: command.turnX + turnKeys * KEY_TURN * seconds,
    turnY: command.turnY + tiltKeys * KEY_TILT * seconds };
  command.turnX = 0;
  command.turnY = 0;
  command.zoom = 0;
  command.wantsJump = false;
  command.wantsThrow = false;
  return result;
}
