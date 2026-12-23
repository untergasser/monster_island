/*
 * The Flammenwesen: the eruption throws them out of the volcano, they run around on its slopes and
 * throw fireballs, and before the next eruption they jump back in (flames.js, volcano.js).
 */
'use strict';

module.exports = async (browser, check) => {
  const countStates = () => browser.run(() => {
    const counts = {};
    for (const { flame } of tester.all('Flammenwesen')) {
      counts[flame.state] = (counts[flame.state] ?? 0) + 1;
    }
    return counts;
  });
  await browser.run(() => {
    tester.keepOnly('Flammenwesen');
    tester.put(-380, -330);                       // at the foot of the volcano
  });
  await browser.play(1);
  const atStart = await countStates();
  check('all 12 are in the volcano at the start', atStart.inside === 12, JSON.stringify(atStart));

  await browser.run(() => {
    volcano.userData.nextEruption = game.time;
    tester.inside = 12;
    tester.mostAtOnce = 0;
  });
  const areOut = await browser.playUntil(() => {
    const inside = tester.all('Flammenwesen').filter(({ flame }) => flame.state === 'inside');
    tester.mostAtOnce = Math.max(tester.mostAtOnce, tester.inside - inside.length);
    tester.inside = inside.length;
    return tester.inside === 0;
  }, 20);
  await browser.draw();
  const mostAtOnce = await browser.run(() => tester.mostAtOnce);
  check('the eruption throws them out one after the other', areOut && mostAtOnce === 1);
  const haveLanded = await browser.playUntil(() => tester.all('Flammenwesen')
    .every(({ flame }) => flame.state === 'roaming'), 30);
  check('all land and run around', haveLanded, JSON.stringify(await countStates()));

  // She stands near one of them. Whoever throws must have stood still for half a second
  await browser.run(() => {
    const [flame] = tester.all('Flammenwesen');
    tester.put(flame.x + 10, flame.z);
    tester.heal();
    tester.throws = 0;
    tester.wrongThrows = 0;
  });
  await browser.playUntil(() => {
    for (const creature of tester.all('Flammenwesen')) {
      if (creature.throwing === 1) {
        tester.throws += 1;
        const stands = creature.speed < 0.3 && creature.flame.stillFor >= 0.5;
        tester.wrongThrows += stands ? 0 : 1;
      }
    }
    return player.hearts < 5;
  }, 60);
  const [hearts, hits, throws, wrongThrows] = await browser.run(() => [player.hearts,
    tester.hits.join(' '), tester.throws, tester.wrongThrows]);
  check('three fireballs cost a heart', hearts === 4 && hits === 'fire fire fire',
    `${hearts} hearts after: ${hits}`);
  check('they throw only after half a second of standing still', throws > 0 && wrongThrows === 0,
    `${throws} fireballs`);

  // She goes away, and the next eruption is near
  await browser.run(() => {
    tester.put(START.x, START.z);
    volcano.userData.eruptionLeft = 0;
    volcano.userData.nextEruption = game.time + 60;
    [tester.flame] = tester.all('Flammenwesen');
    tester.states = [];
  });
  await browser.playUntil(() => {
    const { state } = tester.flame.flame;
    if (tester.states.at(-1) !== state) {
      tester.states.push(state);
    }
    return state === 'inside';
  }, 60);
  const states = await browser.run(() => tester.states.join(' -> '));
  check('before the next eruption they run home and jump into the crater',
    states.endsWith('returning -> jumping -> inside'), states);
};
