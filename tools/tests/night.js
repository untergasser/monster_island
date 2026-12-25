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

/** In the page: whips the player from the middle of the caves in every direction. Tells how often
    this was, and how often she then stuck in a wall. */
function whipInCaves() {
  const result = { count: 0, stuck: 0 };
  for (const cave of WILD_CAVES) {
    for (const [x, z] of cave.points.slice(1)) {
      for (let k = 0; k < 8; k += 1) {
        const inCave = findInCave(x, z);
        tester.put(x, z);
        Object.assign(player, { y: inCave.floor, cave: inCave });
        if (isAtWall(x, player.y, z)) {
          continue;                             // where it is so narrow she cannot stand free
        }
        tester.heal();
        const angle = (k / 8) * Math.PI * 2;
        flingPlayer(Math.sin(angle) * WHIP_SPEED, Math.cos(angle) * WHIP_SPEED);
        for (let frame = 0; frame < 300 && player.flung !== null; frame += 1) {
          flyAfterWhip(1 / 60);
        }
        result.count += 1;
        const floor = floorAt(player.x, player.y + 0.5, player.z).height;
        if (isAtWall(player.x, floor, player.z)) {
          result.stuck += 1;
        }
      }
    }
  }
  return result;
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
    tester.facing = 1;                  // 1: she looks at the Dunkeldino, -1: away from it
    tester.forward = -Infinity;         // her speed in the direction in which she looks
  });
  await browser.playUntil(() => {
    const { dino } = tester;
    tester.uncurl = Math.max(tester.uncurl, dino.uncurl);
    if (player.flung === null) {
      return true;
    }
    const toDino = Math.atan2(dino.x - player.x, dino.z - player.z);
    tester.facing = Math.min(tester.facing, Math.cos(player.heading - toDino));
    const { speedX, speedZ } = player.flung;
    tester.forward = Math.max(tester.forward,
      speedX * Math.sin(player.heading) + speedZ * Math.cos(player.heading));
    return false;
  }, 5);
  const [facing, forward] = await browser.run(() => [tester.facing, tester.forward]);
  check('after the blow she looks at the Dunkeldino and flies back first', facing > 0.95
    && forward < 0, `${facing.toFixed(2)}, ${forward.toFixed(1)} m/s`);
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

  const whips = await browser.run(whipInCaves);
  check('whipped in the caves, she never ends up in a wall', whips.count > 100
    && whips.stuck === 0, `${whips.stuck} of ${whips.count} times`);
};
