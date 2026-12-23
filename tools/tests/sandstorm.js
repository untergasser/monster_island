/*
 * Sandstorms in the desert and snowstorms on the snowy mountains (storms.js): one minute long, and
 * one sees only a few steps far. The thunderstorms are in storm.js.
 */
'use strict';

module.exports = async (browser, check) => {
  /** How far one sees: there, in meters, 95 % are gone in the haze. */
  const look = () => browser.run(() => ({ sight: Math.sqrt(-Math.log(0.05)) / scene.fog.density,
    here: landStorm.here, hasGrains: stormGrains.visible, text: byId('place').textContent }));
  const places = await browser.run(() => {
    tester.keepOnly('Koralle');
    setWeather('dry');
    // The highest place of the mountains lies in the snow
    const [snowX, snowZ] = SNOW_RANGE.reduce((best, one) => (one[2] > best[2] ? one : best));
    return { sand: [PYRAMID.x, PYRAMID.z + 120], snow: [snowX, snowZ], start: [START.x, START.z] };
  });

  for (const [name, text] of [['sand', 'Ein Sandsturm!'], ['snow', 'Ein Schneesturm!']]) {
    await browser.run(([x, z]) => tester.put(x, z), places[name]);
    await browser.play(0.5);
    const before = await look();
    // The next one comes by itself
    await browser.run((kind) => {
      Object.assign(landStorm[kind], { blows: false, left: 1 });
      tester.playUntil(() => landStorm[kind].blows, 2);
      tester.began = game.time;
    }, name);
    await browser.play(6);
    const inside = await look();
    await browser.draw();
    check(`${name}: in the storm one sees only a few steps far`, before.sight > 500
      && inside.sight < 35 && inside.hasGrains && inside.text === text,
    `${before.sight.toFixed(0)} -> ${inside.sight.toFixed(0)} m, ${inside.text}`);
    await browser.run(([x, z]) => tester.put(x, z), places.start);
    await browser.play(0.2);
    const outside = await look();
    check(`${name}: at the start one sees as far as always`, outside.here === 0
      && outside.sight > 500 && !outside.hasGrains, `${outside.sight.toFixed(0)} m`);
    await browser.run(([x, z]) => tester.put(x, z), places[name]);
    const isOver = await browser.playUntil(() => landStorm.here === 0, 90);
    const length = await browser.run(() => game.time - tester.began);
    check(`${name}: after a minute it is over`, isOver && length > 58 && length < 68,
      `${length.toFixed(0)} s`);
  }

  // Into the tomb of the pyramid it does not blow
  await browser.run(() => {
    startStorm('sand');
    tester.put(PYRAMID.x, PYRAMID.z);
    player.y = floorAt(PYRAMID.x, PYRAMID.level, PYRAMID.z).height;
    player.cave = floorAt(PYRAMID.x, player.y + 0.5, PYRAMID.z).cave;
  });
  await browser.play(6);
  const inTomb = await look();
  check('in a cave there is no storm', inTomb.here === 0 && !inTomb.hasGrains);
};
