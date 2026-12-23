/*
 * Lava (volcano.js): it burns her at once and then every ten seconds, it rises in the crater when
 * the volcano breaks out, and in the tunnel she is safe.
 */
'use strict';

/** In the page: for so many seconds she stays where she is. The seconds after which she lost a
    heart, and how high the lava has risen. */
function countLosses(seconds) {
  const from = game.time;
  const losses = [];
  let { hearts } = player;
  let highest = -Infinity;
  tester.playUntil(() => {
    if (player.hearts < hearts) {
      losses.push(game.time - from);
    }
    ({ hearts } = player);
    highest = Math.max(highest, craterLava.level);
    return false;
  }, seconds);
  return { losses, highest, hearts, y: player.y, isInTunnel: player.cave !== null };
}

/** In the page: she stands somewhere with all hearts and has not touched lava yet. y: how high,
    for the tunnel. eruption: so many seconds later the volcano breaks out. */
function standAt(x, z, heading, y, eruption) {
  tester.put(x, z, heading);
  if (y !== null) {
    player.y = y;
    player.cave = floorAt(x, y, z).cave;
  }
  tester.heal();
  player.burnsAgainAt = 0;
  Object.assign(volcano.userData, { nextEruption: game.time + eruption, eruptionLeft: 0, lava: 0 });
}

module.exports = async (browser, check) => {
  const tell = ({ losses }) => (losses.length === 0 ? 'no heart lost'
    : `hearts lost after ${losses.map((second) => second.toFixed(1)).join(', ')} s`);
  await browser.run(() => tester.keepOnly('Koralle'));

  // The pools on the floor of the crater
  const pool = await browser.run(() => LAVA_POOLS[0]);
  await browser.run(standAt, pool.x, pool.z, 0, null, 1000);
  const inPool = await browser.run(countLosses, 21);
  check('lava costs a heart at once, and then one every ten seconds', inPool.losses.length === 3
    && inPool.losses.every((second, k) => Math.abs(second - 10 * k) < 0.3), tell(inPool));
  await browser.run(standAt, pool.x + pool.radius * 1.5, pool.z, 0, null, 1000);
  const besidePool = await browser.run(countLosses, 3);
  check('beside a pool nothing happens to her', besidePool.losses.length === 0, tell(besidePool));

  // An eruption while she stands on the floor of the crater
  const spot = await browser.run(() => {
    let { x } = VOLCANO;
    while (isOnLavaPool(x, VOLCANO.z)) {
      x += 2;
    }
    return { x, z: VOLCANO.z };
  });
  await browser.run(standAt, spot.x, spot.z, 0, null, 4);
  await browser.play(1);
  const warning = await browser.run(() => byId('place').textContent);
  check('in the crater she is warned before', warning.includes('Tunnel'), warning);
  const flooded = await browser.run(countLosses, 14);
  check('the lava rises to the rim, burns her and carries her up', flooded.losses.length === 2
    && Math.abs(flooded.losses[0] - 3) < 1 && flooded.highest > 280 && flooded.y > 280,
  `${tell(flooded)}, lava at ${flooded.highest.toFixed(0)} m, she at ${flooded.y.toFixed(0)} m`);
  await browser.draw();

  // The same eruption, seen from the tunnel. First she only stands there, then she walks out
  const [toCrater, tunnelX, tunnelZ] = [Math.atan2(-10, -7), -590, -538];
  await browser.run(standAt, tunnelX, tunnelZ, toCrater, 154, 1);
  const inTunnel = await browser.run(countLosses, 12);
  check('in the tunnel she is safe', inTunnel.losses.length === 0 && inTunnel.isInTunnel
    && Math.abs(inTunnel.y - 154) < 0.5 && inTunnel.highest > 280, tell(inTunnel));
  await browser.draw();
  await browser.hold('KeyW');
  const atWall = await browser.run(countLosses, 5);
  check('the lava stands in its opening like a wall: she cannot get out, and it burns',
    atWall.isInTunnel && atWall.losses.length === 1, tell(atWall));
  const hasSunk = await browser.playUntil(() => craterLava.level === -Infinity, 40);
  const isOut = await browser.playUntil(() => player.cave === null, 5);
  await browser.release('KeyW');
  check('after the eruption it sinks, and the way is free', hasSunk && isOut);
};
