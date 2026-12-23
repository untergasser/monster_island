/*
 * The Blitzmenschen: they come with the thunderstorm, lightning charges them, and two of their big
 * bolts cost a heart (lightning.js, weather.js).
 */
'use strict';

module.exports = async (browser, check) => {
  await browser.run(() => {
    tester.keepOnly('Blitzmensch');
    const { x, z } = tester.openPlaceNear(200, 400, 12);
    tester.put(x, z);
  });
  await browser.play(2);
  const areAway = await browser.run(() => tester.all('Blitzmensch').map((man) => man.isHidden));
  check('there are 5 Blitzmenschen, away while it is dry',
    areAway.length === 5 && !areAway.includes(false), `${areAway.length}`);

  await browser.run(() => setWeather('storm'));
  const haveCome = await browser.playUntil(() => tester.all('Blitzmensch')
    .every((man) => !man.isHidden), 60);
  const [distances, farthest] = await browser.run(() => [tester.all('Blitzmensch').map((man) =>
    Math.round(Math.hypot(man.x - player.x, man.z - player.z))), STORM_MEN_NEAR[1]]);
  check('in the thunderstorm all of them come near her', haveCome
    && Math.max(...distances) <= farthest, `${distances.join(', ')} m from her`);

  const isCharged = await browser.playUntil(() => tester.all('Blitzmensch')
    .some((man) => man.storm.isCharged), 60);
  check('lightning from the sky charges them', isCharged);
  const isHit = await browser.playUntil(() => tester.hits.length > 0, 120);
  check('a charged one shoots his big bolt at her while she stands still', isHit);
  await browser.draw();
  await browser.playUntil(() => player.hearts < 5, 120);
  const [hearts, hits] = await browser.run(() => [player.hearts, tester.hits.join(' ')]);
  check('two bolts cost one heart', hearts === 4 && hits === 'lightning lightning',
    `${hearts} hearts after: ${hits}`);

  await browser.run(() => setWeather('dry'));
  const haveGone = await browser.playUntil(() => tester.all('Blitzmensch')
    .every((man) => man.isHidden), 120);
  check('when it is dry again they go away', haveGone);
};
