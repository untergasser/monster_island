/*
 * The Blattmonster: they sit in the trees, fall down like leaves when the player comes by, spray
 * acid on the ground and climb up again (leaves.js).
 */
'use strict';

module.exports = async (browser, check) => {
  const isUp = await browser.run(() => {
    tester.keepOnly('Blattmonster');
    return tester.all('Blattmonster').map((leaf) => leaf.leaf.state === 'inTree'
      && leaf.y > groundHeight(leaf.x, leaf.z) + 2);
  });
  check('all 16 sit up in the trees', isUp.length === 16 && !isUp.includes(false));

  // She comes to the other side of the tree of the first one
  await browser.run(() => {
    [tester.leaf] = tester.all('Blattmonster');
    // Only this one: else the others on its tree spray too
    for (const other of tester.all('Blattmonster').slice(1)) {
      other.figure.visible = false;
      creatures.splice(creatures.indexOf(other), 1);
    }
    const { tree } = tester.leaf.leaf;
    const angle = Math.atan2(tree.z - tester.leaf.z, tree.x - tester.leaf.x);
    tester.put(tree.x + Math.cos(angle) * 4, tree.z + Math.sin(angle) * 4);
    tester.heal();
    Object.assign(tester, { states: [], sprays: [], airSprays: 0 });
    const reallySpray = sprayAcid;
    sprayAcid = (creature, ...more) => {
      if (creature === tester.leaf) {
        tester.sprays.push(game.time);
        tester.airSprays += creature.leaf.state === 'ground' ? 0 : 1;
      }
      reallySpray(creature, ...more);
    };
  });
  await browser.playUntil(() => {
    const { state } = tester.leaf.leaf;
    if (tester.states.at(-1) !== state) {
      tester.states.push(state);
    }
    return player.hearts < 5;
  }, 60);
  await browser.draw();
  const [states, sprays, airSprays, hearts, hits] = await browser.run(() => [
    tester.states.join(' -> '), tester.sprays, tester.airSprays, player.hearts,
    tester.hits.join(' ')]);
  check('it falls down when she comes by', states === 'falling -> ground', states);
  const pauses = sprays.slice(1).map((time, k) => time - sprays[k]);
  check('it sprays only on the ground, at most every five seconds', sprays.length > 1
    && airSprays === 0 && Math.min(...pauses) > 4.95,
    `after ${pauses.map((time) => time.toFixed(1)).join(', ')} s again`);
  check('two hits of acid cost a heart', hearts === 4 && hits === 'acid acid',
    `${hearts} hearts after: ${hits}`);

  await browser.run(() => {
    tester.put(START.x, START.z);
    tester.states = [];
  });
  await browser.playUntil(() => {
    const { state } = tester.leaf.leaf;
    if (tester.states.at(-1) !== state) {
      tester.states.push(state);
    }
    return state === 'inTree';
  }, 60);
  const wayHome = await browser.run(() => tester.states.join(' -> '));
  check('alone again it walks home and climbs up its tree',
    wayHome === 'ground -> homeward -> climbing -> inTree', wayHome);
};
