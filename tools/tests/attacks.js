/*
 * What the attacks of the smaller monsters cost: the spear of the Neandertaler, the claws of the
 * Antennenmonster, the bite of the Puschel, the jaws of the plant and the bites of the spider
 * (caveman.js, antenna.js, puschel.js, plant.js, spider.js).
 */
'use strict';

module.exports = async (browser, check) => {
  const look = () => browser.run(() => ({ hearts: player.hearts, hits: tester.hits.join(' ') }));
  const tell = ({ hearts, hits }) => `${hearts} hearts after: ${hits === '' ? 'nothing' : hits}`;
  await browser.run(() => tester.keepOnly('Neandertaler', 'Antennenmonster', 'Puschel',
    'Fleischfressende Pflanze', 'Spinne'));

  await browser.run(() => {
    const man = tester.all('Neandertaler').find((one) => one.caveman.home.cave === null);
    tester.standBefore(man, 14);
    tester.heal();
  });
  await browser.playUntil(() => player.hearts < 5, 30);
  const speared = await look();
  check('the spear of a Neandertaler costs a heart', speared.hearts === 4
    && speared.hits === 'spear', tell(speared));

  await browser.run(() => {
    const [antenna] = tester.all('Antennenmonster');
    const { x, z } = tester.openPlaceNear(antenna.x, antenna.z, 10);
    Object.assign(antenna, { x, z, y: groundHeight(x, z) });
    tester.standBefore(antenna, 8);
    tester.heal();
  });
  // It throws two at a time: after four she has all hearts, the next two make it more than five
  await browser.playUntil(() => tester.hits.length >= 4, 60);
  const scratched = await look();
  await browser.playUntil(() => tester.hits.length >= 6, 60);
  const clawed = await look();
  check('five claws of an Antennenmonster cost a heart', scratched.hearts === 5
    && clawed.hearts === 4, `${tell(scratched)}, ${tell(clawed)}`);

  await browser.run(() => {
    const [puff] = tester.all('Puschel');
    tester.standBefore(puff, 1);
    tester.heal();
  });
  const isThrown = await browser.playUntil(() => player.flung !== null, 10);
  const hasLanded = await browser.playUntil(() => player.flung === null, 5);
  const bitten = await look();
  check('a Puschel bites her away, without costing a heart', isThrown && hasLanded
    && bitten.hearts === 5, tell(bitten));

  await browser.run(() => {
    [tester.plant] = tester.all('Fleischfressende Pflanze');
    tester.standBefore(tester.plant, 2);
    tester.heal();
    player.hasSword = true;
  });
  const isCaught = await browser.playUntil(() => player.caught === tester.plant, 10);
  await browser.play(1.5);
  const heldUntil = [];
  for (let stroke = 1; stroke <= 5; stroke += 1) {
    await browser.press('KeyE');
    await browser.play(0.5);
    heldUntil.push(await browser.run(() => player.caught !== null));
  }
  const freed = await look();
  const isAlive = await browser.run(() => tester.plant.fallen === null
    && tester.plant.wounds === 0);
  check('a plant swallows her, with five strokes of her sword she is free, and it lives on',
    isCaught && heldUntil.join() === 'true,true,true,true,false' && freed.hearts === 5
    && isAlive, tell(freed));

  await browser.playUntil(() => player.flung === null, 5);
  await browser.run(() => {
    tester.standBefore(tester.plant, 2);
    tester.heal();
    tester.plant.plantPause = 0;
    player.hasSword = false;
  });
  await browser.playUntil(() => player.caught === tester.plant, 10);
  await browser.draw();
  const caughtAt = await browser.run(() => game.time);
  await browser.playUntil(() => player.hearts < 5, 20);
  const held = await browser.run(() => game.time) - caughtAt;
  const eaten = await look();
  check('without a sword it costs a heart after ten seconds', Math.abs(held - 10) < 0.1
    && eaten.hearts === 4 && eaten.hits === 'plant', `${held.toFixed(1)} s, ${tell(eaten)}`);

  await browser.playUntil(() => player.flung === null, 5);
  await browser.run(() => {
    tester.spider = tester.all('Spinne').find((one) => one.cave === null);
    tester.put(tester.spider.home.x + 3, tester.spider.home.z);
    tester.heal();
  });
  const isInvisible = await browser.playUntil(() => tester.spider.isInvisible === true, 10);
  await browser.draw();
  await browser.playUntil(() => player.hearts < 5, 25);
  const stung = await look();
  check('a spider attacks invisibly, and three bites cost a heart', isInvisible
    && stung.hearts === 4 && stung.hits === 'spiderBite spiderBite spiderBite', tell(stung));
};
