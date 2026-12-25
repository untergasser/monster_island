/*
 * The guinea pigs: fed with a dandelion they follow the player as a group, also into the caves,
 * the monsters attack them first, and the Flugsaurier land on them and carry them away to their
 * nests (guinea.js, pterosaur.js).
 */
'use strict';

module.exports = async (browser, check) => {
  await browser.run(() => {
    // For the checks in a cave at the end: a spider that lives in one
    tester.spider = tester.all('Spinne').find((one) => one.cave !== null);
    tester.keepOnly('Meerschweinchen', 'Flugsaurier', 'T-Rex', 'Antennenmonster');
    const [flower] = dandelions.userData.list;
    tester.put(flower.x, flower.z);
  });
  await browser.play(0.2);
  check('she picks up a dandelion', await browser.run(() => player.dandelions === 1));

  // She meets a guinea pig on open ground, and walks away from it
  await browser.run(() => {
    [tester.pig] = tester.all('Meerschweinchen');
    const { x, z } = tester.openPlaceNear(tester.pig.x, tester.pig.z, 15);
    Object.assign(tester.pig, { x, z, y: groundHeight(x, z) });
    tester.put(x + 1, z);
  });
  const isFed = await browser.playUntil(() => tester.pig.pet === true, 2);
  check('it eats the dandelion', isFed && await browser.run(() => player.dandelions === 0));
  await browser.run(() => tester.put(tester.pig.x + 13, tester.pig.z));
  const follows = await browser.playUntil(() =>
    Math.hypot(tester.pig.x - player.x, tester.pig.z - player.z) < 6, 5);
  check('then it runs after her', follows);

  // The two ways in which monsters choose whom to attack (shots.js)
  const aims = await browser.run(() => {
    const [antenna] = tester.all('Antennenmonster');
    Object.assign(antenna, { x: player.x + 6, y: player.y, z: player.z });
    return [playerOrPet(antenna, 18) === tester.pig, findEnemy(antenna, 18) === tester.pig];
  });
  check('monsters aim at the guinea pig first', aims[0] && aims[1], aims.join(', '));

  // It does not attack on its own, only after her. The monster stands still and does nothing
  await browser.run(() => {
    const [antenna] = tester.all('Antennenmonster');
    tester.antennaWay = WAYS.antenna;
    WAYS.antenna = () => {};
    const { x, z } = tester.openPlaceNear(antenna.x, antenna.z, 10);
    Object.assign(antenna, { x, z, y: groundHeight(x, z) });
    tester.put(x + 1.5, z, -Math.PI / 2);                       // she looks at it
    Object.assign(tester.pig, { x: x + 3, z, y: groundHeight(x + 3, z) });
    player.hasSword = true;
  });
  await browser.play(5);
  const wounds = await browser.run(() => tester.all('Antennenmonster')[0].wounds);
  check('it leaves a monster alone as long as she does', wounds === 0, `${wounds} wounds`);
  await browser.press('KeyE');
  // It bears three blows: her one blow is not enough
  const isDown = await browser.playUntil(() => tester.all('Antennenmonster')[0].fallen !== null,
    8);
  check('after her blow it helps her: together they defeat the monster', isDown);
  await browser.run(() => {
    WAYS.antenna = tester.antennaWay;
    player.hasSword = false;
  });

  await browser.run(() => {
    const [rex] = tester.all('T-Rex');
    const { x, z } = tester.openPlaceNear(rex.x, rex.z, 12);
    Object.assign(rex, { x, z, y: groundHeight(x, z), homeX: x, homeZ: z });
    Object.assign(tester.pig, { x: x + 5, z, y: groundHeight(x + 5, z) });
    tester.put(x + 9, z);
    tester.heal();
  });
  const isLost = await browser.playUntil(() => tester.pig.fallen !== null, 20);
  check('a T-Rex bites the guinea pig first: it falls over, her hearts stay', isLost
    && await browser.run(() => player.hearts === 5 && tester.pig.pet === false));
  await browser.run(() => tester.put(START.x, START.z));
  await browser.playUntil(() => tester.pig.isHidden === true, 20);
  const isBack = await browser.playUntil(() => tester.pig.isHidden === false, 130);
  const wayFromHome = await browser.run(() => Math.hypot(tester.pig.x - tester.pig.homeX,
    tester.pig.z - tester.pig.homeZ));
  check('after two minutes it is back at its home, wild', isBack && wayFromHome < 1
    && await browser.run(() => tester.pig.pet === false));

  // A Flugsaurier begins its hunt: one that is just circling, not on its way with a guinea pig
  await browser.run(() => {
    tester.hunter = tester.all('Flugsaurier').find((one) => one.hunt.state === 'circling');
    tester.hunter.hunt.nextHunt = 0;
  });
  const lands = await browser.playUntil(() => tester.hunter.hunt.state === 'grabbing', 60);
  await browser.play(0.5);
  await browser.draw();
  const sits = await browser.run(() => {
    const { y, flying, hunt: { prey } } = tester.hunter;
    return { up: y - groundHeight(prey.x, prey.z), open: flying };
  });
  check('a Flugsaurier lands on a guinea pig and folds its wings', lands && sits.up < 1.2
    && sits.open < 0.2, `its middle ${sits.up.toFixed(1)} m above the ground`);
  const takesOff = await browser.playUntil(() => tester.hunter.hunt.state === 'carrying', 10);
  check('it takes the guinea pig into its claws and takes off', takesOff
    && await browser.run(() => tester.hunter.hunt.prey.snatchedBy === tester.hunter));
  await browser.play(3);
  await browser.draw();
  const height = await browser.run(() => {
    const { prey } = tester.hunter.hunt;
    return prey.y - groundHeight(prey.x, prey.z);
  });
  check('the guinea pig hangs in its claws', height > 2, `${height.toFixed(1)} m above the ground`);
  const isGone = await browser.playUntil(() => tester.hunter.hunt.prey.isHidden === true, 200);
  const wayFromNest = await browser.run(() => {
    const { x, z, hunt: { nest } } = tester.hunter;
    return Math.hypot(x - nest.x, z - nest.z);
  });
  check('it carries it away to its nest', isGone && wayFromNest < 2,
    `${wayFromNest.toFixed(1)} m from it`);
  const isThere = await browser.playUntil(() => tester.hunter.hunt.prey.isHidden === false, 10);
  const wayFromFirst = await browser.run(() => {
    const { x, z, firstHome } = tester.hunter.hunt.prey;
    return Math.hypot(x - firstHome.x, z - firstHome.z);
  });
  check('the guinea pig is back at its first home at once', isThere && wayFromFirst < 1,
    `${wayFromFirst.toFixed(1)} m from it`);
  const circles = await browser.playUntil(() => tester.hunter.hunt.state === 'circling', 250);
  check('then it circles in the sky again', circles);
  const nestlings = await browser.run(() => nestPeaks.map((nest) => tester.all('Flugsaurier')
    .filter((one) => one.hunt.nest === nest).length));
  check('two of them share every nest', nestlings.length > 0
    && nestlings.every((count) => count === 2), nestlings.join(', '));

  // Nine wild ones around her, and dandelions for all of them
  const following = await browser.run(() => {
    tester.keepOnly('Meerschweinchen');
    tester.put(30, 1080, Math.PI);
    const pigs = tester.all('Meerschweinchen').filter((pig) => pig.fallen === null).slice(0, 9);
    for (const pig of tester.all('Meerschweinchen')) {
      pig.pet = false;
    }
    for (const pig of pigs) {
      Object.assign(pig, { x: player.x + 0.8, z: player.z, y: groundHeight(player.x, player.z) });
      player.dandelions = 1;
      tester.playUntil(() => false, 0.2);
      tester.put(player.x, player.z - 2, Math.PI);
    }
    return { count: followingPets().length, left: player.dandelions };
  });
  check('at most seven follow her, the next one gets no dandelion', following.count === 7
    && following.left === 1, `${following.count} follow her`);
  await browser.play(3);
  await browser.hold('KeyW');
  await browser.play(3);
  const group = await browser.run(() => {
    const pets = followingPets();
    let [nearest, farthest] = [Infinity, 0];
    tester.playUntil(() => {
      for (const pet of pets) {
        farthest = Math.max(farthest, Math.hypot(pet.x - player.x, pet.z - player.z));
        for (const other of pets.filter((one) => one !== pet)) {
          nearest = Math.min(nearest, Math.hypot(pet.x - other.x, pet.z - other.z));
        }
      }
      return false;
    }, 4);
    return { nearest, farthest };
  });
  await browser.release('KeyW');
  await browser.draw();
  check('they run behind her as a group, and none stands inside another', group.nearest > 0.5
    && group.farthest < 6, `at least ${group.nearest.toFixed(2)} m apart, at most `
    + `${group.farthest.toFixed(1)} m behind her`);

  // They follow her from before the entrance of a cave deep into it, and out again
  await browser.run(() => {
    const { cave } = tester.spider;
    // She walks along the middle of the tunnel, from and to so many meters behind the entrance.
    // Returns how near to a wall a guinea pig came, above 1 it is inside the rock
    tester.walkTunnel = (from, to) => {
      let along = from;
      let nearWall = 0;
      tester.playUntil(() => {
        along += Math.sign(to - from) * 5 / 60;
        const spot = caveSpot(cave, along);
        const y = along > 0 ? spot.floor : groundHeight(spot.x, spot.z);
        Object.assign(player, { x: spot.x, y, z: spot.z, speed: 0 });
        for (const pig of followingPets().filter((one) => one.cave !== null)) {
          const inCave = findInCave(pig.x, pig.z);
          nearWall = Math.max(nearWall, inCave === null ? 9 : inCave.side / inCave.width);
        }
        return Math.abs(along - from) >= Math.abs(to - from);
      }, 60);
      tester.playUntil(() => false, 2);
      return nearWall;
    };
    tester.howTheyDo = () => ({
      inCave: followingPets().filter((pig) => pig.cave === cave).length,
      outside: followingPets().filter((pig) => pig.cave === null).length,
      farthest: Math.max(...followingPets().map((pig) =>
        Math.hypot(pig.x - player.x, pig.y - player.y, pig.z - player.z))),
    });
    const before = caveSpot(cave, -14);
    tester.put(before.x, before.z, Math.atan2(before.alongX, before.alongZ));
    followingPets().forEach((pig, number) => {
      const x = before.x + (number - 3) * 0.6;
      Object.assign(pig, { x, z: before.z, y: groundHeight(x, before.z) });
    });
  });
  const inside = await browser.run(() => {
    const nearWall = tester.walkTunnel(-14, tester.spider.cave.lengths.at(-1) - 6);
    return { nearWall, ...tester.howTheyDo() };
  });
  await browser.draw();
  check('all seven follow her into a cave, between its walls', inside.inCave === 7
    && inside.farthest < 8 && inside.nearWall <= 1, `${inside.inCave} inside, at most `
    + `${inside.farthest.toFixed(1)} m from her`);
  const out = await browser.run(() => {
    tester.walkTunnel(tester.spider.cave.lengths.at(-1) - 6, -14);
    return tester.howTheyDo();
  });
  check('and out again', out.outside === 7 && out.farthest < 8,
    `${out.outside} outside, at most ${out.farthest.toFixed(1)} m from her`);

  // The spider that lives there goes for a guinea pig first
  const isBitten = await browser.run(() => {
    const { spider } = tester;
    creatures.push(spider);
    spider.figure.visible = true;
    spider.restUntil = 0;
    // Away from the spider, toward the middle of the tunnel
    const step = spider.along > spider.cave.lengths.at(-1) / 2 ? -1 : 1;
    const spot = caveSpot(spider.cave, spider.along + 6 * step);
    Object.assign(player, { x: spot.x, y: spot.floor, z: spot.z });
    followingPets().forEach((pig, number) => {
      const near = caveSpot(spider.cave, spider.along + (4 - 0.3 * number) * step);
      Object.assign(pig, { x: near.x, y: near.floor, z: near.z, cave: spider.cave });
    });
    tester.heal();
    return tester.playUntil(() => followingPets().length < 7
      || followingPets().some((pig) => Object.keys(pig.hits).length > 0), 20);
  });
  check('a spider in the cave bites a guinea pig first, her hearts stay', isBitten
    && await browser.run(() => player.hearts === 5));
};
