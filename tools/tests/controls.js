/*
 * Keys and mouse: walking, looking around, bumping into a tree, swimming in a lake and in the
 * river (controls.js, player.js).
 */
'use strict';

/** How far two directions are apart, from 0 to half a turn. */
function between(a, b) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

/** In the page: a tree with a trunk on a flat meadow, with nothing else near it. */
function findLonelyTree() {
  for (let i = 0; i < obstacles.x.length; i += 1) {
    const x = obstacles.x[i];
    const z = obstacles.z[i];
    const radius = obstacles.radius[i];
    const isTree = radius > 0.35 && radius < 0.9 && obstacles.top[i] - groundHeight(x, z) > 5;
    if (!isTree || z < 200 || z > 800 || Math.abs(x) > 700) {
      continue;
    }
    let isGood = true;
    for (let way = -8; way <= 8 && isGood; way += 2) {
      isGood = steepness(x, z + way) < 0.15 && isDry(x, z + way, 1)
        && findInCave(x, z + way) === null;
    }
    for (let k = 0; k < obstacles.x.length && isGood; k += 1) {
      isGood = k === i || Math.abs(obstacles.x[k] - x) > 6 || Math.abs(obstacles.z[k] - z) > 10;
    }
    if (isGood) {
      return { x, z, radius };
    }
  }
  throw new Error('no lonely tree');
}

/** In the page: a place in the middle of the river in the jungle, and where the water flows. */
function findRiverPlace() {
  for (const [x, z] of RIVER) {
    const river = riverAt(x, z);
    if (x > 600 && x < 900 && river.level - groundHeight(x, z) > 1.8) {
      return { x, z, flowX: river.flowX, flowZ: river.flowZ };
    }
  }
  throw new Error('no place in the river');
}

module.exports = async (browser, check) => {
  const look = () => browser.run(() => ({ x: player.x, y: player.y, z: player.z,
    heading: player.heading, angle: view.angle, pitch: view.pitch,
    isSwimming: player.isSwimming }));

  // She walks to the north, and meanwhile the mouse turns the view
  await browser.run(() => tester.put(30, 1080, Math.PI));
  await browser.hold('KeyW');
  await browser.play(1);
  const walking = await look();
  await browser.mouse('mousePressed', 240, 160);
  await browser.mouse('mouseMoved', 440, 160);
  await browser.play(1);
  const looking = await look();
  check('the mouse turns the view', between(looking.angle, walking.angle) > 0.8,
    `${walking.angle.toFixed(2)} -> ${looking.angle.toFixed(2)}`);
  check('she keeps her way while one looks around',
    between(looking.heading, walking.heading) < 0.05,
    `${walking.heading.toFixed(2)} -> ${looking.heading.toFixed(2)}`);
  check('she walks on meanwhile', looking.z < walking.z - 3,
    `${(walking.z - looking.z).toFixed(1)} m in a second`);
  await browser.play(2.5);
  const holding = await look();
  check('the view stays while the mouse is held', between(holding.angle, looking.angle) < 0.1,
    `${looking.angle.toFixed(2)} -> ${holding.angle.toFixed(2)}`);
  await browser.mouse('mouseReleased', 440, 160);
  await browser.play(5);
  const released = await look();
  check('afterwards the camera swings back behind her',
    between(released.angle, released.heading) < 0.3,
    `${between(released.angle, released.heading).toFixed(2)} beside her way`);
  await browser.release('KeyW');

  // The arrow keys turn and tilt the view, then W walks where one looks
  await browser.play(1);
  const before = await look();
  await browser.hold('ArrowLeft');
  await browser.play(0.6);
  await browser.release('ArrowLeft');
  await browser.hold('ArrowUp');
  await browser.play(0.6);
  await browser.release('ArrowUp');
  const turned = await look();
  check('arrow left turns the view', turned.angle - before.angle > 0.5,
    `${before.angle.toFixed(2)} -> ${turned.angle.toFixed(2)}`);
  check('arrow up looks up', turned.pitch < before.pitch - 0.3,
    `${before.pitch.toFixed(2)} -> ${turned.pitch.toFixed(2)}`);
  check('the arrow keys do not move her',
    Math.hypot(turned.x - before.x, turned.z - before.z) < 0.1);
  await browser.hold('KeyW');
  await browser.play(1.5);
  await browser.release('KeyW');
  const newWay = await look();
  check('W walks where one looks', between(newWay.heading, turned.angle) < 0.3,
    `heading ${newWay.heading.toFixed(2)}, the view was ${turned.angle.toFixed(2)}`);

  // Straight toward a tree: she bounces off and goes past it
  const tree = await browser.run(findLonelyTree);
  await browser.run(({ x, z }) => {
    tester.put(x + 0.05, z + 6, Math.PI);
    tester.closest = Infinity;
  }, tree);
  await browser.hold('KeyW');
  const isPast = await browser.playUntil(({ x, z }) => {
    tester.closest = Math.min(tester.closest, Math.hypot(player.x - x, player.z - z));
    return player.z < z - 4;
  }, 6, tree);
  await browser.release('KeyW');
  const closest = await browser.run(() => tester.closest);
  check('she never walks into the trunk', closest > tree.radius + 0.3,
    `the trunk has ${tree.radius.toFixed(2)} m, she was ${closest.toFixed(2)} m away`);
  check('she gets past the tree in the same direction', isPast);

  // Swimming in the lake and in the river
  await browser.run(() => tester.put(LAKES[1].x, LAKES[1].z));
  await browser.play(1.5);
  const swimming = await look();
  const level = await browser.run(() => LAKES[1].level);
  check('she swims in the lake', swimming.isSwimming && Math.abs(swimming.y - level + 1.05) < 0.1,
    `her feet are ${(level - swimming.y).toFixed(2)} m below the surface`);
  await browser.draw();
  const place = await browser.run(findRiverPlace);
  await browser.run(({ x, z }) => tester.put(x, z), place);
  await browser.play(0.5);
  const from = await look();
  await browser.play(2);
  const to = await look();
  const way = (to.x - from.x) * place.flowX + (to.z - from.z) * place.flowZ;
  check('the river carries her downstream', to.isSwimming && way > 2,
    `${way.toFixed(1)} m in two seconds`);
};
