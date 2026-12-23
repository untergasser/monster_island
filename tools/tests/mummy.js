/*
 * The pyramid and the Mumie in its tomb (pyramid.js, mummy.js): it sleeps until she comes near,
 * follows her, costs a heart with every stroke and never leaves the pyramid.
 */
'use strict';

/** In the page: she stands in the tomb, so many meters north or south of its middle. */
function standInTomb(ahead, heading) {
  const { x, z, level } = PYRAMID;
  tester.put(x, z + ahead, heading);
  player.y = floorAt(x, level + 0.3, z + ahead).height;
  player.cave = floorAt(x, player.y + 0.5, z + ahead).cave;
  tester.heal();
}

module.exports = async (browser, check) => {
  const others = await browser.run(() => creatures.filter((one) => one.cave === TOMB
    || one.dino?.cave === TOMB).map((one) => one.kind.name));
  check('nobody else lives in the pyramid', others.join() === 'Mumie', others.join(', '));
  await browser.run(() => {
    tester.keepOnly('Mumie', 'Sarkophag');
    [tester.mummy] = tester.all('Mumie');
  });

  // Through the gate into the tomb
  await browser.run(() => tester.put(PYRAMID.x, PYRAMID.z + 58, Math.PI));
  await browser.hold('KeyW');
  const isInside = await browser.playUntil(() => player.cave !== null, 6);
  await browser.release('KeyW');
  const name = await browser.run(() => player.cave?.cave.name);
  check('she walks through the gate into the pyramid', isInside && name === 'Grab der Mumie', name);

  await browser.run(standInTomb, 10, Math.PI);
  await browser.play(4);
  const isAsleep = await browser.run(() => tester.mummy.isDozing);
  await browser.run(standInTomb, -0.5, Math.PI);
  const wakesUp = await browser.playUntil(() => !tester.mummy.isDozing, 2);
  check('the Mumie sleeps until she comes near', isAsleep && wakesUp);
  await browser.playUntil(() => player.hearts < 5, 15);
  await browser.draw();
  const [hearts, hits] = await browser.run(() => [player.hearts, tester.hits.join(' ')]);
  check('it comes to her and strikes: that costs a heart', hearts === 4 && hits === 'mummy',
    `${hearts} hearts after: ${hits}`);

  // She runs away, out of the pyramid
  await browser.run(standInTomb, 4, 0);
  await browser.hold('KeyW');
  const farthest = await browser.run(() => {
    let ahead = -Infinity;
    tester.playUntil(() => {
      ahead = Math.max(ahead, tester.mummy.z - PYRAMID.z);
      return player.z > PYRAMID.z + PYRAMID.half + 15;
    }, 25);
    return ahead;
  });
  await browser.release('KeyW');
  const isOut = await browser.run(() => player.cave === null
    && player.z > PYRAMID.z + PYRAMID.half + 14);
  const sleepsAgain = await browser.playUntil(() => tester.mummy.isDozing, 60);
  const toCoffin = await browser.run(() => {
    const { x, z } = coffinSpot();
    return Math.hypot(tester.mummy.x - x, tester.mummy.z - z);
  });
  check('she gets out, the Mumie stays inside and lies down again', isOut && farthest < 40
    && sleepsAgain && toCoffin < 1, `it came up to ${(44 - farthest).toFixed(0)} m from the door`);

  // Right behind the door she is safe, even if the Mumie is awake and close to her
  await browser.run(standInTomb, 42, 0);
  const atDoor = await browser.run(() => {
    const { mummy } = tester;
    Object.assign(mummy, { x: player.x, z: player.z - 8, y: player.y, isDozing: false,
      huntTime: 0, restUntil: 0 });
    let nearest = Infinity;
    tester.playUntil(() => {
      nearest = Math.min(nearest, PYRAMID.z + 44 - mummy.z);
      return false;
    }, 9);
    return nearest;
  });
  const isSafe = await browser.run(() => tester.hits.length === 0);
  check('it does not come up to the door', atDoor > 4.8 && atDoor < 7 && isSafe,
    `up to ${atDoor.toFixed(1)} m from it`);

  // Five strokes with her sword
  await browser.run(standInTomb, -6, Math.PI);
  await browser.run(() => {
    const { mummy } = tester;
    player.hasSword = true;
    Object.assign(mummy, { x: player.x, z: player.z - 1.5, y: player.y, heading: 0, wounds: 0,
      isDozing: false, huntTime: 0, restUntil: 0, nextStroke: game.time + 100 });
  });
  const standing = [];
  for (let stroke = 1; stroke <= 5; stroke += 1) {
    await browser.press('KeyE');
    await browser.play(0.6);
    standing.push(await browser.run(() => tester.mummy.fallen === null));
  }
  check('five strokes defeat it', standing.join() === 'true,true,true,true,false',
    standing.join(', '));
};
