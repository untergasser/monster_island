/*
 * Fingers: the left half of the screen is a stick for walking, on the right half a finger turns
 * the view (controls.js).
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
};
