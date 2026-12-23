/*
 * The pause (P, Esc or the button on touch screens) and the help page (H): the game stands still,
 * and what is pressed or dragged meanwhile does not count (game.js).
 */
'use strict';

module.exports = async (browser, check) => {
  const look = () => browser.run(() => ({ isPaused: game.isPaused, isShown: !byId('paused').hidden,
    title: byId('pausedTitle').textContent, hasHelp: !byId('helpText').hidden, time: game.time,
    x: player.x, z: player.z, isOnGround: player.isOnGround, angle: view.angle,
    map: byId('map').className }));
  await browser.play(1);

  await browser.press('KeyP');
  const paused = await look();
  check('P: the pause is shown', paused.isPaused && paused.isShown && paused.title === 'Pause'
    && !paused.hasHelp, paused.title);
  await browser.play(2);
  const later = await look();
  check('during the pause the time stands still', later.time === paused.time,
    `${paused.time.toFixed(2)} s -> ${later.time.toFixed(2)} s`);
  await browser.hold('KeyW');
  await browser.play(1);
  await browser.release('KeyW');
  await browser.press('KeyM');
  const pressed = await look();
  check('W and M do nothing during the pause', pressed.x === paused.x && pressed.z === paused.z
    && pressed.map === paused.map);
  await browser.press('KeyP');
  await browser.play(1);
  const goingOn = await look();
  check('P again: the game goes on', !goingOn.isPaused && !goingOn.isShown
    && goingOn.time > paused.time);

  await browser.press('KeyH');
  const helping = await look();
  const rows = await browser.run(() => byId('helpText').querySelectorAll('tr').length);
  await browser.play(1);
  const stillHelping = await look();
  check('H: the help is shown, and the game stands still', helping.isPaused && helping.hasHelp
    && helping.title === 'Hilfe' && rows > 5 && stillHelping.time === helping.time,
    `${rows} rows of keys`);
  await browser.press('KeyH');
  const afterHelp = await look();
  check('H again: the game goes on', !afterHelp.isPaused && !afterHelp.isShown);

  await browser.press('Escape');
  const escaped = await look();
  await browser.click('help');
  const switched = await look();
  check('Esc: the pause is shown, its button "Hilfe" shows the help', escaped.isPaused
    && !escaped.hasHelp && switched.isPaused && switched.hasHelp);
  await browser.click('resume');
  const resumed = await look();
  check('the button "Weiterspielen": the game goes on', !resumed.isPaused && !resumed.isShown);

  // Jumping and dragging with the mouse during the pause must not happen afterwards
  await browser.press('KeyP');
  const beforeDrag = await look();
  await browser.press('Space');
  await browser.mouse('mousePressed', 20, 300);
  await browser.mouse('mouseMoved', 220, 300);
  await browser.mouse('mouseReleased', 220, 300);
  await browser.play(0.5);
  await browser.press('KeyP');
  await browser.play(0.2);
  const afterDrag = await look();
  check('jumping and dragging during the pause does not count afterwards',
    beforeDrag.isPaused && !afterDrag.isPaused && afterDrag.isOnGround
    && Math.abs(afterDrag.angle - beforeDrag.angle) < 0.05,
    `on the ground: ${afterDrag.isOnGround}, view ${beforeDrag.angle.toFixed(2)} -> `
    + afterDrag.angle.toFixed(2));

  // Another size of the window clears the picture: the island is drawn again, also in the pause
  await browser.press('KeyP');
  const pictures = await browser.run(() => tester.pictures);
  await browser.resize(300, 320);
  const canvas = await browser.run(() => ({ width: renderer.domElement.width,
    pictures: tester.pictures }));
  check('in the pause the island is drawn again in a new window size',
    canvas.width === 300 && canvas.pictures > pictures, `${canvas.width} pixels wide`);
  await browser.press('KeyP');

  // On a touch screen a button for the pause appears with the first touch
  await browser.resize(480, 320, true);
  await browser.touch('touchStart', [{ x: 100, y: 200, id: 1 }]);
  await browser.touch('touchEnd', []);
  const button = await browser.middleOf('pause');
  await browser.touch('touchStart', [{ ...button, id: 2 }]);
  await browser.touch('touchEnd', []);
  const touched = await look();
  check('on touch screens a button shows the pause', button.x > 0 && touched.isPaused
    && touched.title === 'Pause', `it is at ${button.x}, ${button.y}`);
};
