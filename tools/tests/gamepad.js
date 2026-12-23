/*
 * Game controllers (gamepad.js). They are only pretended: the test puts them where the browser
 * tells what is pressed. First a small one with a cross and ten buttons, which sends the same as
 * the real one of Sertronics, then one with sticks that the browser knows, like those of an Xbox.
 */
'use strict';

/** The numbers of the buttons, on the small one by what is printed on them. */
const SMALL = { X: 0, A: 1, B: 2, Y: 3, L: 4, R: 5, select: 8, start: 9 };
const LARGE = { lower: 0, leftTrigger: 6, rightTrigger: 7, up: 12 };

/** In the page: plugs in a controller on which nothing is pressed. As on real ones, its cross or
    its sticks are not exactly in the middle. */
function plugIn(mapping, buttonCount, axisCount) {
  tester.controller = {
    mapping, axes: Array(axisCount).fill(-0.004),
    buttons: Array.from({ length: buttonCount }, () => ({ pressed: false })),
  };
  navigator.getGamepads = () => [null, tester.controller, null, null];
  const news = new Event('gamepadconnected');
  news.gamepad = tester.controller;
  window.dispatchEvent(news);
}

/** In the page: pulls its plug out. */
function pullOut() {
  navigator.getGamepads = () => [null, null, null, null];
  window.dispatchEvent(new Event('gamepaddisconnected'));
}

/** In the page: for whom the texts about controllers in the introduction are that one can see. */
function readTexts() {
  const texts = byId('intro').querySelectorAll('.without-gamepad, .for-gamepad, '
    + '.for-small-gamepad');
  const shown = [...texts].filter((text) => getComputedStyle(text).display !== 'none');
  return [...new Set(shown.map((text) => text.className))].join(', ');
}

module.exports = async (browser, check) => {
  const set = (button, isDown) => browser.run((number, pressed) => {
    tester.controller.buttons[number] = { pressed };
  }, button, isDown);
  const hold = (button) => set(button, true);
  const release = (button) => set(button, false);
  const press = async (button) => {
    await hold(button);
    await browser.play(0.1);
    await release(button);
    await browser.play(0.05);
  };
  /** The cross or the sticks: [to the right, down], from -1 to 1, for the right stick two more. */
  const push = (...axes) => browser.run((values) => { tester.controller.axes = values; }, axes);
  const look = () => browser.run(() => ({ x: player.x, z: player.z, speed: player.speed,
    heading: player.heading, isOnGround: player.isOnGround, angle: view.angle, pitch: view.pitch,
    isStriking: player.strikeAt !== null, meat: player.meat, isPaused: game.isPaused,
    hasHelp: !byId('helpText').hidden, map: byId('map').className,
    isInPlane: player.plane !== null, text: byId('place').textContent }));
  const lookAtPlane = () => browser.run(() => {
    const [{ isRolling, nose, tilt, gas }] = tester.all('Flugzeug');
    return { isRolling, nose, tilt, gas };
  });

  // The introduction, which openGame() has closed already
  await browser.run(() => {
    game.isRunning = false;
    byId('intro').hidden = false;
  });
  const textsBefore = await browser.run(readTexts);
  await browser.run(plugIn, '', 10, 2);
  const textsAfter = await browser.run(readTexts);
  check('the introduction explains the buttons when there is a controller',
    textsBefore === 'without-gamepad' && textsAfter.includes('for-small-gamepad')
    && !textsAfter.includes('without'), `${textsBefore} -> ${textsAfter}`);
  await press(SMALL.start);
  const begun = await browser.run(() => ({ isRunning: game.isRunning, isPaused: game.isPaused,
    hasIntro: !byId('intro').hidden }));
  check('Start begins the game', begun.isRunning && !begun.isPaused && !begun.hasIntro);

  // Walking with the cross
  await browser.run(() => tester.put(30, 1080, Math.PI));
  await push(0, -1);
  await browser.play(1);
  const walking = await look();
  await hold(SMALL.Y);
  await browser.play(1);
  await release(SMALL.Y);
  const running = await look();
  const [walked, ran] = [1080 - walking.z, walking.z - running.z];
  check('the cross makes her walk, with Y she runs', walked > 2.5 && walked < 4.6 && ran > 6,
    `${walked.toFixed(1)} m and ${ran.toFixed(1)} m in a second`);
  await push(-0.004, -0.004);
  await browser.play(1);
  const standing = await look();
  check('let go she stands', standing.speed < 0.1);
  await push(1, 0);
  await browser.play(1);
  await push(0, 0);
  const aside = await look();
  check('the cross to the right: she walks to the right', aside.x - standing.x > 2,
    `${(aside.x - standing.x).toFixed(1)} m`);
  await browser.play(1);
  const ahead = await look();
  // She goes on in her way while R is held and the cross turns the view
  await push(0, -1);
  await browser.play(0.5);
  const before = await look();
  await hold(SMALL.R);
  await browser.play(0.3);
  await push(-1, 0);
  await browser.play(0.6);
  await push(0, -1);
  await browser.play(0.4);
  const looking = await look();
  await release(SMALL.R);
  await push(0, 0);
  await browser.play(1);
  const behind = await look();
  await push(1, 0);
  await browser.play(0.4);
  await press(SMALL.L);
  await browser.play(0.8);
  const called = await look();
  await push(0, 0);
  const awayFromBehind = ({ angle, heading }) => Math.abs(Math.atan2(Math.sin(angle - heading),
    Math.cos(angle - heading)));
  check('R and the cross turn the view, let go or with L it is behind her again',
    awayFromBehind(looking) > 0.9 && looking.pitch < before.pitch - 0.2 && looking.speed > 3.5
    && Math.abs(looking.heading - before.heading) < 0.05 && awayFromBehind(behind) < 0.05
    && awayFromBehind(called) < 0.05, `${awayFromBehind(looking).toFixed(1)} rad to the side, then `
    + `${awayFromBehind(behind).toFixed(2)} and ${awayFromBehind(called).toFixed(2)}`);

  // The round buttons
  await browser.run(() => Object.assign(tester, { jumps: 0, wasOnGround: true }));
  await hold(SMALL.B);
  await browser.playUntil(() => {
    tester.jumps += tester.wasOnGround && !player.isOnGround ? 1 : 0;
    tester.wasOnGround = player.isOnGround;
    return false;
  }, 2);
  await release(SMALL.B);
  const jumps = await browser.run(() => tester.jumps);
  check('B: she jumps, held down only once', jumps === 1, `${jumps} jumps`);
  await browser.run(() => {
    player.hasSword = true;
    player.meat = 2;
  });
  await press(SMALL.A);
  const striking = await look();
  await browser.play(0.6);
  await press(SMALL.X);
  const throwing = await look();
  check('A strikes with the sword, X throws meat', striking.isStriking && striking.meat === 2
    && throwing.meat === 1);

  // Under water the cross steers her like the airplane
  const depth = () => browser.run(() => (player.dive === null ? 0
    : waterLevel(player.x, player.z) - player.y));
  await browser.run(() => {
    tester.put(40, 1420, 0);
    player.y = -SWIM_DEPTH;
  });
  await browser.play(0.2);
  await press(SMALL.Y);
  await push(0, -1);
  await browser.play(2.5);
  const deep = await depth();
  await push(0, 1);
  await browser.play(2.5);
  const higher = await depth();
  await push(0, 0);
  await browser.run(() => tester.put(30, 1080, Math.PI));
  check('Y dives, the cross forward goes down, back up', deep > 4 && higher < deep - 1,
    `${deep.toFixed(1)} m deep, then ${higher.toFixed(1)} m`);

  // The map, the pause and the help
  await press(SMALL.select);
  const large = await look();
  await press(SMALL.select);
  const small = await look();
  check('Select shows the large map', large.map === 'large' && small.map === '');
  await press(SMALL.start);
  const paused = await look();
  await press(SMALL.X);
  const helping = await look();
  check('Start is the pause, X shows the help there', paused.isPaused && !paused.hasHelp
    && helping.isPaused && helping.hasHelp && helping.meat === 1);
  await push(0, 1);
  await browser.play(0.3);
  await push(0, 0);
  const scrolled = await browser.run(() => byId('paused').firstElementChild.scrollTop);
  check('the cross moves the help', scrolled > 60, `${scrolled.toFixed(0)} pixels`);
  await press(SMALL.B);
  const goingOn = await look();
  check('B goes on, without a jump', !goingOn.isPaused && goingOn.isOnGround);

  // In the airplane
  await browser.run(() => {
    const [plane] = tester.all('Flugzeug');
    tester.put(plane.x, plane.z - 3, 0);
  });
  await browser.play(0.1);
  await press(SMALL.B);
  const inside = await look();
  await hold(SMALL.B);
  await browser.playUntil(() => player.plane.speed > 16.3, 8);
  const rolling = await look();
  check('in the airplane B gives gas, and the hints are for a controller', inside.isInPlane
    && inside.text.startsWith('B: schneller') && rolling.text.startsWith('Nach hinten'),
  `${inside.text}, ${rolling.text}`);
  await push(0, 1);
  await browser.play(3);
  await push(0, 0);
  const climbing = await lookAtPlane();
  await browser.play(3);
  const level = await lookAtPlane();
  await release(SMALL.B);
  await push(0, -1);
  await browser.play(1);
  await push(0, 0);
  const sinking = await lookAtPlane();
  check('the cross back lifts its nose, forward lowers it', !climbing.isRolling
    && climbing.nose > 0.3 && Math.abs(level.nose) < 0.05 && sinking.nose < -0.3,
  `${climbing.nose.toFixed(2)}, ${level.nose.toFixed(2)}, ${sinking.nose.toFixed(2)}`);
  await push(1, 0);
  await browser.play(1.5);
  await push(0, 0);
  const leaning = await lookAtPlane();
  check('the cross to the right: it leans to the right', leaning.tilt > 0.6,
    `${leaning.tilt.toFixed(2)} radians`);

  // Its plug is pulled out while she flies
  await browser.run(pullOut);
  await browser.play(0.1);
  const pulled = await look();
  await browser.press('KeyP');
  await browser.play(0.1);
  const again = await look();
  check('when it is unplugged, the game waits', pulled.isPaused
    && pulled.text === 'Der Controller ist weg' && !again.isPaused);

  // The one with sticks: how far they are pushed counts, and looking does not change her way
  await browser.run(plugIn, 'standard', 17, 4);
  const otherTexts = await browser.run(readTexts);
  await browser.run(() => tester.put(30, 1080, Math.PI));
  await push(0, -0.5, 0, 0);
  await browser.play(1);
  const half = await look();
  await push(0, -1, 0, 0);
  await browser.play(1);
  const full = await look();
  check('a stick pushed half makes her walk slowly', 1080 - half.z > 0.6 && 1080 - half.z < 2.6
    && half.z - full.z > 3, `${(1080 - half.z).toFixed(1)} m, ${(half.z - full.z).toFixed(1)} m`);
  await push(0, -1, 0.8, 0);
  await browser.play(1);
  const turned = await look();
  await push(0, 0, 0, -1);
  await browser.play(0.6);
  const upward = await look();
  await push(0, 0, 0, 0);
  check('the right stick turns and tilts the view, she keeps her way',
    turned.angle < full.angle - 1 && Math.abs(turned.heading - full.heading) < 0.1
    && upward.pitch < turned.pitch - 0.3, `view ${full.angle.toFixed(1)} -> `
    + `${turned.angle.toFixed(1)}, way ${full.heading.toFixed(1)} -> ${turned.heading.toFixed(1)}`);
  await press(LARGE.lower);
  const jumping = await look();
  await browser.play(1);
  await browser.run(() => tester.put(30, 1080, Math.PI));
  await hold(LARGE.up);
  await browser.play(1);
  await release(LARGE.up);
  const crossing = await look();
  check('its lower button jumps, its cross walks, and its texts are others', !jumping.isOnGround
    && crossing.z < 1077.5 && otherTexts.includes('for-gamepad')
    && !otherTexts.includes('without') && otherTexts !== textsAfter, otherTexts);
  await browser.run(() => {
    const [plane] = tester.all('Flugzeug');
    Object.assign(plane, { x: 0, y: 200, z: 1400, heading: 0, speed: 30, gas: 0.5, nose: 0,
      tilt: 0, isRolling: false });
    player.plane = plane;
  });
  await hold(LARGE.rightTrigger);
  await browser.play(0.5);
  await release(LARGE.rightTrigger);
  const more = await lookAtPlane();
  await hold(LARGE.leftTrigger);
  await browser.play(0.5);
  await release(LARGE.leftTrigger);
  const less = await lookAtPlane();
  check('the triggers give and take gas', more.gas > 0.7 && less.gas < more.gas - 0.2,
    `${more.gas.toFixed(2)}, ${less.gas.toFixed(2)}`);

  // Browsers that know nothing about controllers
  await browser.run(() => {
    player.plane = null;
    navigator.getGamepads = undefined;
    tester.put(30, 1080, Math.PI);
  });
  await browser.hold('KeyW');
  await browser.play(1);
  await browser.release('KeyW');
  const keys = await look();
  check('without controllers the keys work as before', 1080 - keys.z > 2.5,
    `${(1080 - keys.z).toFixed(1)} m in a second`);
};
