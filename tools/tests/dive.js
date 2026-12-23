/*
 * Diving (dive.js): she dives where she swims, is steered like the airplane, and comes up again.
 * With a game controller and on a touch screen: see gamepad.js and touch.js.
 */
'use strict';

module.exports = async (browser, check) => {
  const look = () => browser.run(() => {
    const water = waterLevel(player.x, player.z);
    return { x: player.x, z: player.z, heading: player.heading, speed: player.speed,
      depth: water - player.y, camera: water - camera.position.y, density: scene.fog.density,
      isDiving: player.dive !== null, isSwimming: player.isSwimming,
      text: byId('place').textContent };
  });
  const holdFor = async (seconds, ...keys) => {
    for (const key of keys) {
      await browser.hold(key);
    }
    await browser.play(seconds);
    for (const key of keys) {
      await browser.release(key);
    }
  };

  // Far out in the sea, without Tinti, who would squirt ink into her face
  await browser.run(() => {
    tester.keepOnly('Koralle');
    tester.put(40, 1420, 0);
    player.y = -SWIM_DEPTH;
  });
  await browser.play(1);
  const swimming = await look();
  check('where she swims, she is told how to dive', swimming.isSwimming && !swimming.isDiving
    && swimming.text === 'Umschalttaste: tauchen', swimming.text);

  await holdFor(2.5, 'ShiftLeft');
  const down = await look();
  check('shift: she dives, the longer the deeper', down.isDiving && down.depth > 4,
    `${down.depth.toFixed(1)} m deep`);
  await browser.play(1);
  const level = await look();
  await browser.play(2);
  const onward = await look();
  const way = Math.hypot(onward.x - level.x, onward.z - level.z);
  check('let go she swims on by herself, at the same depth', way > 4
    && Math.abs(onward.depth - level.depth) < 0.3, `${way.toFixed(1)} m in 2 seconds`);
  check('the camera is under water too, and one sees only what is near', onward.camera > 0
    && onward.density > 10 * swimming.density,
  `haze ${swimming.density.toFixed(4)} -> ${onward.density.toFixed(4)}`);

  await holdFor(1.5, 'KeyW');
  const fast = await look();
  await holdFor(1.5, 'KeyS');
  const slow = await look();
  check('W makes her faster, S slower', fast.speed > 4.2 && slow.speed < 0.8,
    `${fast.speed.toFixed(1)} and ${slow.speed.toFixed(1)} meters per second`);
  await holdFor(1, 'KeyD');
  const right = await look();
  check('D: she swims a curve to the right', right.heading < slow.heading - 1,
    `${(right.heading - slow.heading).toFixed(1)} radians`);

  await browser.hold('Space');
  const isUp = await browser.playUntil(() => player.dive === null, 15);
  await browser.release('Space');
  await browser.play(0.5);
  const above = await look();
  check('space brings her up again, there she swims as before', isUp && above.isSwimming
    && above.depth < 1.2, `${above.depth.toFixed(1)} m deep`);

  // To the ground of a lake
  const lowest = await browser.run(() => {
    const [, lake] = LAKES;
    tester.put(lake.x, lake.z, 0);
    player.y = lake.level - SWIM_DEPTH;
    tester.playUntil(() => false, 0.2);
    keysDown.add('ShiftLeft');
    command.wantsDive = true;
    let nearest = Infinity;
    tester.playUntil(() => {
      const body = player.y + 2 * DIVER_BELOW;                    // she lies a little higher
      nearest = Math.min(nearest, body - groundHeight(player.x, player.z));
      return false;
    }, 12);
    keysDown.clear();
    return nearest;
  });
  check('she comes down to the ground of a lake, not into it', lowest < 1 && lowest > 0.2,
    `${lowest.toFixed(2)} m above it`);

  // Toward the beach it gets shallow
  await browser.run(() => {
    tester.put(40, 1260, Math.PI);
    player.y = -SWIM_DEPTH;
    tester.playUntil(() => false, 0.2);
  });
  await browser.press('ShiftLeft');
  await browser.play(0.3);
  const starts = await look();
  const isOut = await browser.playUntil(() => player.dive === null, 60);
  const atBeach = await look();
  check('where it gets shallow she comes up by herself', starts.isDiving && isOut
    && atBeach.z < 1240, `at ${atBeach.z.toFixed(0)}`);
};
