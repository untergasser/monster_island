/*
 * Fingers: the left half of the screen is a stick for walking, on the right half a finger turns
 * the view. In the airplane the stick gives gas and leans it, and two buttons fly higher and lower;
 * in the water they dive and come up (controls.js, plane.js, dive.js).
 */
'use strict';

module.exports = async (browser, check) => {
  const look = () => browser.run(() => ({ z: player.z, heading: player.heading,
    angle: view.angle, hasJump: getComputedStyle(byId('jump')).display !== 'none' }));

  await browser.resize(480, 320, true);
  await browser.run(() => tester.put(30, 1080, Math.PI));
  const thumb = { x: 100, y: 220, id: 1 };
  await browser.touch('touchStart', [thumb]);
  thumb.y = 170;
  await browser.touch('touchMove', [thumb]);
  await browser.play(1);
  const walking = await look();
  check('with the first touch the button for jumping appears', walking.hasJump);
  check('the stick makes her walk', walking.z < 1077,
    `${(1080 - walking.z).toFixed(1)} m in a second`);

  // Meanwhile a second finger turns the view
  const finger = { x: 360, y: 160, id: 2 };
  await browser.touch('touchStart', [thumb, finger]);
  finger.x = 264;
  await browser.touch('touchMove', [thumb, finger]);
  await browser.play(1);
  const looking = await look();
  check('the second finger turns the view', Math.abs(looking.angle - walking.angle) > 0.3,
    `${walking.angle.toFixed(2)} -> ${looking.angle.toFixed(2)}`);
  check('she keeps her way while one looks around',
    Math.abs(looking.heading - walking.heading) < 0.05 && looking.z < walking.z - 3,
    `heading ${walking.heading.toFixed(2)} -> ${looking.heading.toFixed(2)}`);
  await browser.touch('touchEnd', []);

  // Beside the airplane the red arrow gets her into it, then there are other buttons
  const lookAtButtons = () => browser.run(() => ['jump', 'sink', 'strike', 'throw'].filter((id) =>
    getComputedStyle(byId(id)).display !== 'none').join(' '));
  await browser.run(() => {
    [tester.plane] = tester.all('Flugzeug');
    tester.put(tester.plane.x, tester.plane.z - 3, 0);
    Object.assign(player, { hasSword: true, meat: 2 });
  });
  await browser.play(0.1);
  const onFoot = await lookAtButtons();
  const up = { ...await browser.middleOf('jump'), id: 3 };
  await browser.touch('touchStart', [up]);
  await browser.touch('touchEnd', []);
  await browser.play(0.1);
  const inPlane = await lookAtButtons();
  check('the buttons fit to what she does', onFoot === 'jump strike throw'
    && inPlane === 'jump sink strike', `${onFoot} -> ${inPlane}`);

  // The stick gives gas, and the red arrow lifts the nose as long as it is held
  const pilot = () => browser.run(() => ({ isRolling: tester.plane.isRolling,
    nose: tester.plane.nose, tilt: tester.plane.tilt }));
  Object.assign(thumb, { x: 100, y: 220 });
  await browser.touch('touchStart', [thumb]);
  thumb.y = 150;
  await browser.touch('touchMove', [thumb]);
  await browser.playUntil(() => tester.plane.speed > 16.5, 8);
  await browser.touch('touchStart', [thumb, up]);
  await browser.play(3);
  const climbing = await pilot();
  await browser.touch('touchEnd', []);
  await browser.play(3);
  const straight = await pilot();
  check('stick up and red arrow: the airplane starts and climbs, let go it flies straight on',
    !climbing.isRolling && climbing.nose > 0.3 && Math.abs(straight.nose) < 0.05,
    `nose ${climbing.nose.toFixed(2)} -> ${straight.nose.toFixed(2)}`);
  const down = { ...await browser.middleOf('sink'), id: 4 };
  await browser.touch('touchStart', [down]);
  await browser.play(1);
  const sinking = await pilot();
  await browser.touch('touchEnd', []);
  check('the blue arrow lowers its nose', sinking.nose < -0.3, `nose ${sinking.nose.toFixed(2)}`);
  Object.assign(thumb, { x: 100, y: 220 });
  await browser.touch('touchStart', [thumb]);
  thumb.x = 160;
  await browser.touch('touchMove', [thumb]);
  await browser.play(1.5);
  const leaning = await pilot();
  await browser.touch('touchEnd', []);
  check('the stick to the right: it leans to the right', leaning.tilt > 0.6,
    `${leaning.tilt.toFixed(2)} radians`);

  // In the sea the blue arrow dives, the red one brings her up again
  await browser.run(() => {
    tester.put(40, 1420, 0);
    player.y = -SWIM_DEPTH;
  });
  await browser.play(0.2);
  const inWater = await lookAtButtons();
  await browser.touch('touchStart', [down]);
  await browser.play(2);
  await browser.touch('touchEnd', []);
  const depth = await browser.run(() => (player.dive === null ? 0 : -player.y));
  await browser.touch('touchStart', [up]);
  const isUp = await browser.playUntil(() => player.dive === null, 10);
  await browser.touch('touchEnd', []);
  check('in the water the blue arrow dives, the red one brings her up', depth > 3 && isUp
    && inWater.includes('sink'), `${depth.toFixed(1)} m deep, with the buttons ${inWater}`);
};
