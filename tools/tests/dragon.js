/*
 * The Bossdrache: before an eruption it flies out of the volcano, circles around its top and
 * shoots lava and lightning. Later it lands in the crater again (dragon.js, volcano.js).
 */
'use strict';

module.exports = async (browser, check) => {
  await browser.run(() => {
    tester.keepOnly('Bossdrache');
    [tester.boss] = tester.all('Bossdrache');
    volcano.userData.nextEruption = game.time + 12;
  });
  const isCircling = await browser.playUntil(() => tester.boss.boss?.state === 'circling', 60);
  const height = await browser.run(() => tester.boss.y - VOLCANO.rim);
  check('before an eruption it flies out and circles around the top', isCircling && height > 30,
    `${Math.round(height)} m above the rim`);

  // She stands on the slope below its way, a little ahead of it
  const look = () => browser.run(() => [player.hearts, tester.hits.join(' ')]);
  await browser.run(() => {
    const { boss } = tester.boss;
    const angle = boss.angle + 0.6;
    tester.put(VOLCANO.x + Math.cos(angle) * BOSS_CIRCLE.radius,
      VOLCANO.z + Math.sin(angle) * BOSS_CIRCLE.radius);
    boss.aimLeft = 0;
    tester.heal();
  });
  await browser.playUntil(() => {
    tester.boss.boss.usesLava = true;                   // first only lava
    return tester.hits.length > 0;
  }, 30);
  const [heartsAfterLava, lava] = await look();
  await browser.draw();
  check('its lava costs a heart at once', heartsAfterLava === 4 && lava === 'lava',
    `${heartsAfterLava} hearts after: ${lava}`);
  await browser.run(() => {
    shots.userData.shotList = [];
    tester.heal();
  });
  await browser.playUntil(() => {
    tester.boss.boss.usesLava = false;                  // then only lightning
    return player.hearts < 5;
  }, 30);
  const [heartsAfterBolts, bolts] = await look();
  check('two of its bolts cost a heart as well', heartsAfterBolts === 4
    && bolts === 'dragonBolt dragonBolt', `${heartsAfterBolts} hearts after: ${bolts}`);

  await browser.run(() => tester.put(START.x, START.z));
  const hasLanded = await browser.playUntil(() => tester.boss.boss.state === 'crater', 180);
  const depth = await browser.run(() => VOLCANO.rim - tester.boss.y);
  check('after the eruption it lands in the crater again', hasLanded && depth > 50,
    `${Math.round(depth)} m below the rim`);
};
