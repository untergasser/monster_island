/*
 * The T-Rex: a wild one bites, meat makes it tame, and then the player can ride it (trex.js).
 */
'use strict';

module.exports = async (browser, check) => {
  await browser.run(() => {
    tester.keepOnly('T-Rex', 'Sternmonster');
    tester.rex = tester.all('T-Rex')[0];
    const { x, z } = tester.openPlaceNear(tester.rex.x, tester.rex.z, 12);
    Object.assign(tester.rex, { x, z, y: groundHeight(x, z), homeX: x, homeZ: z });
    tester.standBefore(tester.rex, 6);
  });
  await browser.playUntil(() => player.hearts < 5, 30);
  const [hearts, hits] = await browser.run(() => [player.hearts, tester.hits.join(' ')]);
  check('a wild T-Rex bites her: that costs a heart', hearts === 4 && hits === 'bite',
    `${hearts} hearts after: ${hits}`);

  await browser.run(() => {
    tester.standBefore(tester.rex, 10);
    tester.rex.trex.nextBite = game.time + 60;
    player.meat = 1;
  });
  await browser.press('KeyF');
  const isTame = await browser.playUntil(() => game.time < tester.rex.trex.tameUntil, 30);
  check('F throws her meat, the T-Rex eats it and is tame', isTame
    && await browser.run(() => player.meat === 0));

  // Beside it she jumps onto its back, and W steers it
  await browser.run(() => tester.standBefore(tester.rex, 2.5));
  await browser.play(2.5);                              // until it has eaten
  await browser.press('Space');
  await browser.play(0.2);
  const from = await browser.run(() => ({ isRiding: player.riding === tester.rex,
    x: tester.rex.x, z: tester.rex.z }));
  await browser.hold('KeyW');
  await browser.play(2);
  await browser.release('KeyW');
  const to = await browser.run(() => ({ x: tester.rex.x, z: tester.rex.z,
    height: player.y - tester.rex.y }));
  const way = Math.hypot(to.x - from.x, to.z - from.z);
  check('she jumps onto the tame T-Rex and rides it', from.isRiding && way > 3 && to.height > 1,
    `${way.toFixed(1)} m in two seconds, ${to.height.toFixed(1)} m above the ground`);

  await browser.run(() => {
    const { rex } = tester;
    const x = rex.x + Math.sin(rex.heading) * 2.5;
    const z = rex.z + Math.cos(rex.heading) * 2.5;
    [tester.star] = tester.all('Sternmonster');
    Object.assign(tester.star, { x, z, y: groundHeight(x, z) });
    rex.trex.nextBite = 0;
  });
  const hasBitten = await browser.playUntil(() => Boolean(tester.star.flung), 5);
  check('while she rides it, it bites a monster', hasBitten);
  await browser.draw();
  await browser.press('Space');
  await browser.play(0.2);
  check('jumping again, she gets off', await browser.run(() => player.riding === null));
};
