/*
 * The night: bats and Dunkeldinos come out of their caves. The Dunkeldino unrolls its tail, and the
 * whip throws the player away (dino.js, bats.js).
 */
'use strict';

/** In the page: a Dunkeldino and in front of it the player, on open ground near its cave. */
function meetOutside(distance) {
  const { dino } = tester;
  const door = doorOf(dino.dino.cave);
  const { x, z } = tester.openPlaceNear(door.x, door.z, 18, nearCaves);
  Object.assign(dino, { x, z, y: groundHeight(x, z), whipping: 0, huntTime: 0, restUntil: 0 });
  dino.dino.nextWhip = 0;
  tester.standBefore(dino, distance);
  tester.heal();
}

module.exports = async (browser, check) => {
  await browser.run(() => tester.keepOnly('Dunkeldino', 'Fledermaus'));
  await browser.play(2);
  const areInCaves = await browser.run(() => tester.all('Dunkeldino').map((dino) =>
    dino.dino.state === 'cave'));
  check('there are 8 Dunkeldinos, by day in the caves',
    areInCaves.length === 8 && !areInCaves.includes(false), `${areInCaves.length}`);

  await browser.run(() => setDayTime('night'));
  const batsAreOut = await browser.playUntil(() => tester.all('Fledermaus')
    .some((bat) => bat.batState === 'outside'), 60);
  check('at night the bats fly out of the caves', batsAreOut);
  // Near this cave is enough open ground for the whip
  const dinoIsOut = await browser.playUntil(() => {
    tester.dino = tester.all('Dunkeldino').find((dino) => dino.dino.state === 'outside'
      && dino.dino.cave.name === 'Höhle im Hügel');
    return tester.dino !== undefined;
  }, 60);
  check('at night the Dunkeldinos come out of the caves', dinoIsOut);

  // The whip: the tail unrolls, she flies away and crashes
  await browser.run(meetOutside, 7);
  const isWhipped = await browser.playUntil(() => player.flung !== null, 20);
  await browser.draw();
  await browser.run(() => {
    tester.from = { x: player.x, z: player.z };
    tester.uncurl = 0;
  });
  await browser.playUntil(() => {
    tester.uncurl = Math.max(tester.uncurl, tester.dino.uncurl);
    return player.flung === null;
  }, 5);
  const [way, uncurl, hearts, hits] = await browser.run(() => [Math.hypot(
    player.x - tester.from.x, player.z - tester.from.z), tester.uncurl, player.hearts,
    tester.hits.join(' ')]);
  check('a Dunkeldino unrolls its tail and whips her away: that costs a heart', isWhipped
    && way > 5 && uncurl > 0.9 && hearts === 4 && hits === 'whip',
    `she flies ${way.toFixed(1)} m, ${hearts} hearts after: ${hits}`);

  // A bat in the air cannot be whipped: the Dunkeldino must not wait for it
  await browser.run(meetOutside, 7);
  const isPreferred = await browser.playUntil(() => {
    const { dino } = tester;
    const bat = tester.all('Fledermaus').find((one) => one.batState === 'outside');
    Object.assign(bat, { x: dino.x + 1, y: dino.y + 3, z: dino.z });
    return player.flung !== null;
  }, 20);
  check('it whips her although a bat flies nearer', isPreferred);

  // Something is in its way, so it cannot come nearer than 3.5 m
  await browser.run(meetOutside, 3.5);
  await browser.run(() => {
    tester.stepAhead = stepAhead;
    stepAhead = () => false;
  });
  const reachesHer = await browser.playUntil(() => player.flung !== null, 20);
  await browser.run(() => {
    stepAhead = tester.stepAhead;
  });
  check('it also reaches her when it cannot come quite near', reachesHer);

  await browser.run(() => {
    const door = doorOf(tester.dino.dino.cave);
    Object.assign(tester.dino, { x: door.x, z: door.z });
    tester.put(START.x, START.z);
    setDayTime('day');
  });
  const isBack = await browser.playUntil(() => tester.dino.dino.state === 'cave', 60);
  check('by day it goes back into its cave', isBack);
};
