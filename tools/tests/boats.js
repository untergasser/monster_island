/*
 * Boats (boats.js): they lie in shallow water at the shores, the player gets in and out and rows
 * them, also down the river to the sea, and the Sepia attacks them.
 */
'use strict';

/** In the page: she sits in the first boat, so many meters from the first Sepia toward the open
    sea, with all her hearts. */
function sitNearSepia(distance) {
  const { boat, sepia } = tester;
  tester.heal();
  Object.assign(sepia, { restUntil: 0, huntTime: 0 });
  const heading = Math.atan2(sepia.x, sepia.z);             // away from the island
  Object.assign(boat, { x: sepia.x + Math.sin(heading) * distance, y: 0,
    z: sepia.z + Math.cos(heading) * distance, speed: 0, blows: 0, heading });
  player.boat = boat;
  sitInBoat(boat);
  view.angle = boat.heading;
}

/** In the page, for every picture: she steers the boat along the river. Tells when it is in the
    sea. */
function followRiver() {
  const { boat } = tester;
  let nearest = 0;
  let least = Infinity;
  RIVER.forEach(([x, z], number) => {
    const distance = Math.hypot(x - boat.x, z - boat.z);
    if (distance < least) {
      least = distance;
      nearest = number;
    }
  });
  const [goalX, goalZ] = RIVER[Math.min(RIVER.length - 1, nearest + 3)];
  view.angle = Math.atan2(goalX - boat.x, goalZ - boat.z);
  player.wayAngle = null;                         // so that W counts from this view
  return boat.x > 1230;
}

module.exports = async (browser, check) => {
  const look = () => browser.run(() => ({ x: tester.boat.x, z: tester.boat.z,
    isIn: player.boat === tester.boat, hearts: player.hearts, hits: tester.hits.join(' ') }));
  const wayBetween = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
  await browser.run(() => {
    [tester.boat] = tester.all('Boot');
    [tester.sepia] = tester.all('Sepia');
  });

  // In every place: enough water to go, and land near it
  const badPlaces = await browser.run(() => tester.all('Boot').filter((boat) => {
    let toLand = Infinity;
    for (let away = 1; away < 16; away += 1) {
      for (let k = 0; k < 16; k += 1) {
        const angle = (k / 16) * Math.PI * 2;
        if (waterDepth(boat.x + Math.cos(angle) * away, boat.z + Math.sin(angle) * away) < 0) {
          toLand = Math.min(toLand, away);
        }
      }
    }
    const depth = waterDepth(boat.x, boat.z);
    return depth < BOAT_DRAFT + 0.1 || depth > 1.3 || toLand > 14;
  }).map((boat) => `${boat.x.toFixed(0)}, ${boat.z.toFixed(0)}`));
  const count = await browser.run(() => tester.all('Boot').length);
  check('the boats lie in shallow water near the land', count === 15 && badPlaces.length === 0,
    badPlaces.length === 0 ? `${count} boats` : badPlaces.join(' and '));

  // In, away from the shore, back to the shore, out
  await browser.run(() => tester.put(tester.boat.x + 2, tester.boat.z, tester.boat.heading));
  await browser.play(0.3);
  await browser.press('Space');
  await browser.play(0.2);
  const from = await look();
  check('the space key beside a boat: she sits in it', from.isIn);
  await browser.run(() => { view.angle = tester.boat.heading; });
  await browser.hold('KeyW');
  await browser.play(6);
  await browser.release('KeyW');
  const to = await look();
  await browser.draw();
  check('W rows it', wayBetween(from, to) > 18, `${wayBetween(from, to).toFixed(1)} m in 6 s`);
  await browser.run(() => {
    view.angle = tester.boat.heading + Math.PI;
    tester.shallowest = Infinity;
  });
  await browser.hold('KeyW');
  await browser.playUntil(() => {
    tester.shallowest = Math.min(tester.shallowest, waterDepth(tester.boat.x, tester.boat.z));
    return false;
  }, 15);
  await browser.release('KeyW');
  const shallowest = await browser.run(() => tester.shallowest);
  check('it stops where the water is too shallow', shallowest > 0.45 && shallowest < 0.8,
    `in ${shallowest.toFixed(2)} m of water`);
  await browser.press('Space');
  await browser.play(0.3);
  const out = await browser.run(() => ({ isIn: player.boat !== null,
    isSwimming: player.isSwimming, depth: waterDepth(player.x, player.z) }));
  check('the space key again: she gets out at the shore', !out.isIn && !out.isSwimming
    && out.depth < 0.8);

  // The Sepia holds the boat and strikes three times
  await browser.run(sitNearSepia, 12);
  const isHeld = await browser.playUntil(() => tester.boat.heldBy === tester.sepia, 15);
  const heldAt = await browser.run(() => game.time);
  await browser.play(1);
  await browser.draw();
  await browser.playUntil(() => tester.boat.fallen !== null, 20);
  const held = await browser.run(() => game.time) - heldAt;
  const sunk = await look();
  check('a Sepia holds a boat that comes near', isHeld);
  check('its third blow sinks the boat, and that costs a heart', !sunk.isIn && sunk.hearts === 4
    && sunk.hits === 'sepia' && Math.abs(held - 6) < 0.5,
  `after ${held.toFixed(1)} s, ${sunk.hearts} hearts after: ${sunk.hits}`);
  await browser.playUntil(() => tester.boat.isHidden === true, 15);
  await browser.run(() => { tester.boat.fallen.age = COMES_BACK - 1; });
  await browser.playUntil(() => tester.boat.fallen === null, 5);
  const isBack = await browser.run(() => {
    const { boat } = tester;
    return boat.fallen === null && Math.hypot(boat.x - boat.homeX, boat.z - boat.homeZ) < 1;
  });
  check('later the boat lies at its shore again', isBack);

  // She can flee, or fight with her sword
  await browser.run(sitNearSepia, 12);
  await browser.hold('KeyW');
  await browser.play(25);
  await browser.release('KeyW');
  const fled = await look();
  const ahead = await browser.run(() => Math.hypot(tester.boat.x - tester.sepia.x,
    tester.boat.z - tester.sepia.z));
  check('she can row away from it', fled.isIn && fled.hearts === 5 && ahead > 20,
    `${ahead.toFixed(0)} m ahead`);
  await browser.run(sitNearSepia, 8);
  await browser.run(() => {
    player.hasSword = true;
    player.meat = 0;
  });
  let timesFree = 0;
  for (let k = 0; k < 3; k += 1) {
    // After every stroke it lets go, swims off for a moment and comes back
    await browser.playUntil(() => tester.boat.heldBy === tester.sepia, 15);
    await browser.press('KeyE');
    await browser.play(0.6);
    timesFree += await browser.run(() => !tester.boat.heldBy) ? 1 : 0;
  }
  check('every stroke with her sword makes it let go', timesFree === 3, `${timesFree} of 3`);
  const fought = await browser.run(() => ({ hasFallen: tester.sepia.fallen !== null,
    meat: player.meat, hearts: player.hearts }));
  check('the third one defeats it and gives meat', fought.hasFallen && fought.meat === 1
    && fought.hearts === 5, `${fought.hearts} hearts`);

  // From the large lake down the river to the sea
  await browser.run(() => {
    tester.keepOnly('Boot');
    const { boat } = tester;
    Object.assign(boat, { x: 385, y: waterLevel(385, 197), z: 197, speed: 0, heldBy: null });
    player.boat = boat;
    sitInBoat(boat);
  });
  await browser.hold('ShiftLeft');
  await browser.hold('KeyW');
  const isInSea = await browser.playUntil(followRiver, 130);
  await browser.release('KeyW');
  await browser.release('ShiftLeft');
  const end = await look();
  check('she can row down the river to the sea', isInSea && end.isIn,
    `until ${end.x.toFixed(0)}, ${end.z.toFixed(0)}`);
};
