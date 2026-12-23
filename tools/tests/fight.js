/*
 * Fighting (fight.js): blows, falling over and coming back, her sword and what it brings, and how
 * she wakes up at the start when all her hearts are gone. And the monsters themselves
 * (creatures.js): nobody walks through them, and they do not follow her for ever.
 */
'use strict';

/** In the page: one creature of every kind that can be defeated gets all its blows. Returns the
    names of those that do not fall over at the last one. */
function defeatOneOfEach() {
  tester.victims = [];
  const wrong = new Set();
  for (const kind of KINDS.filter((one) => one.lives !== undefined)) {
    const all = tester.all(kind.name);
    const victim = all.find((one) => one.isHidden !== true) ?? all[0];
    victim.isHidden = false;                      // the Blitzmenschen are away while it is dry
    for (let blow = 1; blow <= kind.lives; blow += 1) {
      hurtCreature(victim, game.time);
      const hasFallen = victim.fallen !== null;
      if (hasFallen !== (blow === kind.lives)) {
        wrong.add(kind.name);
      }
    }
    tester.victims.push(victim);
  }
  return [...wrong];
}

/** In the page: a creature of this kind stands still on open ground, and she stands before it. */
function meet(name, distance) {
  const creature = tester.all(name).find((one) => one.fallen === null);
  const { x, z } = tester.openPlaceNear(creature.x, creature.z, 8);
  Object.assign(creature, { x, z, y: groundHeight(x, z), homeX: x, homeZ: z, isResting: true,
    timer: 1000, speed: 0 });
  tester.standBefore(creature, distance);
  tester.victim = creature;
}

/** In the page: a creature that does not move stands between her and the place where she wants to
    go. The one before it is out of the way. */
function blockHerWay(name) {
  if (tester.guard !== undefined) {
    tester.guard.isHidden = true;
  }
  const { x, z } = tester.openPlaceNear(START.x + 150, START.z - 200, 9);
  const guard = tester.all(name).find((one) => one.fallen === null);
  WAYS.standStill = () => {};
  Object.assign(guard, { x, z, y: groundHeight(x, z), heading: 0.7, cave: null, isHidden: false,
    kind: { ...guard.kind, way: 'standStill' } });
  tester.guard = guard;
  tester.nearest = Infinity;
  tester.put(x + 6, z, -Math.PI / 2);
}

/** In the page, for every picture: she is always eight meters ahead of the T-Rex, on its way out of
    its area. untilItRests: tells when it has given up. */
function stayAhead(untilItRests) {
  const { rex } = tester;
  const away = Math.atan2(rex.x - rex.homeX, rex.z - rex.homeZ);
  player.x = rex.x + Math.sin(away) * 8;
  player.z = rex.z + Math.cos(away) * 8;
  player.y = groundHeight(player.x, player.z);
  tester.farthest = Math.max(tester.farthest, Math.hypot(rex.x - rex.homeX, rex.z - rex.homeZ));
  return untilItRests && rex.restUntil > game.time;
}

module.exports = async (browser, check) => {
  /** She strikes with the key E, so many times. */
  const strike = async (times) => {
    for (let k = 0; k < times; k += 1) {
      await browser.press('KeyE');
      await browser.play(0.6);
    }
  };
  const lookAtVictim = () => browser.run(() => ({ wounds: tester.victim.wounds,
    hasFallen: tester.victim.fallen !== null, meat: player.meat }));

  // Every kind: over, gone, back. First all of them move for a moment
  await browser.play(0.5);
  const wrong = await browser.run(defeatOneOfEach);
  const count = await browser.run(() => tester.victims.length);
  check('every kind falls over at its last blow, not before', wrong.length === 0 && count >= 15,
    wrong.length === 0 ? `${count} kinds` : wrong.join(', '));
  const areGone = await browser.playUntil(() => tester.victims.every((victim) =>
    victim.isHidden === true && victim.fallen.isGone), 30);
  check('they sink into the ground', areGone);
  await browser.run(() => {
    for (const victim of tester.victims) {
      victim.fallen.age = COMES_BACK - 1;         // guinea.js waits the whole two minutes
    }
  });
  await browser.playUntil(() => tester.victims.every((victim) => victim.fallen === null), 5);
  const missing = await browser.run(() => tester.victims.filter((victim) => {
    const isSomewhere = [victim.x, victim.y, victim.z].every(Number.isFinite);
    const isAtHome = RETURNS[victim.kind.way] !== undefined
      || Math.hypot(victim.x - victim.homeX, victim.z - victim.homeZ) < 15;
    return victim.fallen !== null || victim.wounds > 0 || !isSomewhere || !isAtHome;
  }).map((victim) => victim.kind.name));
  check('later all of them are back at their homes', missing.length === 0, missing.join(', '));

  // The sword against a monster: with E or a click, but not when one drags the view
  await browser.run(() => tester.keepOnly('Sternmonster', 'Pferd', 'Meerschweinchen', 'T-Rex',
    'Antennenmonster', 'Fleischfressende Pflanze', 'Puschel', 'Dunkeldino'));
  await browser.run(meet, 'Sternmonster', 2.2);
  await strike(1);
  const unarmed = await lookAtVictim();
  check('without a sword she cannot strike', unarmed.wounds === 0);
  await browser.run(() => { player.hasSword = true; });
  await strike(1);
  const first = await lookAtVictim();
  await browser.mouse('mousePressed', 200, 160);
  await browser.mouse('mouseMoved', 210, 160);
  await browser.mouse('mouseReleased', 210, 160);
  await browser.play(0.6);
  const dragged = await lookAtVictim();
  await browser.mouse('mousePressed', 200, 160);
  await browser.mouse('mouseReleased', 200, 160);
  await browser.play(0.6);
  const clicked = await lookAtVictim();
  check('E and a click strike, dragging does not',
    first.wounds === 1 && dragged.wounds === 1 && clicked.wounds === 2,
    `wounds ${first.wounds}, ${dragged.wounds}, ${clicked.wounds}`);
  await strike(1);
  const beaten = await lookAtVictim();
  await browser.play(0.8);
  await browser.draw();
  check('the third stroke defeats a Sternmonster, which gives no meat', beaten.hasFallen
    && beaten.meat === 0);

  // Animals give meat, dandelions are cut, and her own guinea pig is spared
  await browser.run(meet, 'Pferd', 2.4);
  await strike(3);
  const horse = await lookAtVictim();
  check('a horse gives meat', horse.hasFallen && horse.meat === 1, `${horse.meat} leg of meat`);
  await browser.run(() => {
    const flower = dandelions.userData.list.find((one) => game.time >= one.backAt);
    tester.put(flower.x + 1.9, flower.z, -Math.PI / 2);
    player.dandelions = 0;
  });
  await browser.play(0.2);
  const before = await browser.run(() => player.dandelions);
  await strike(1);
  const after = await browser.run(() => player.dandelions);
  check('a stroke picks a dandelion', before === 0 && after === 1, `${before} -> ${after}`);
  await browser.run(meet, 'Meerschweinchen', 1.2);
  await browser.run(() => {
    tester.victim.pet = true;
    Object.assign(player, { dandelions: 0, meat: 0 });
  });
  await strike(1);
  const pet = await lookAtVictim();
  await browser.run(() => {
    const pig = tester.victim;
    Object.assign(pig, { pet: false, isResting: true, timer: 1000 });
    tester.standBefore(pig, 1);
  });
  await strike(1);
  const wild = await lookAtVictim();
  check('her own guinea pig is spared, a wild one gives meat', pet.wounds === 0 && !pet.hasFallen
    && wild.hasFallen && wild.meat === 1);

  // All hearts gone
  await browser.run(() => {
    tester.put(200, 420);
    tester.heal();
    tester.pig = tester.all('Meerschweinchen').find((one) => one.fallen === null);
    Object.assign(tester.pig, { x: 202, z: 420, y: groundHeight(202, 420), pet: true });
    Object.assign(player, { hearts: 1, hasSword: true, meat: 2, dandelions: 3 });
    hitPlayer(game.time, 'bite');
  });
  await browser.play(2.2);
  const asleep = await browser.run(() => ({ isAsleep: player.sleep !== null,
    hearts: player.hearts, isDark: document.body.classList.contains('asleep') }));
  await browser.draw();
  check('without hearts she falls asleep, and it gets dark', asleep.isAsleep && asleep.isDark
    && asleep.hearts === 0);
  await browser.playUntil(() => player.sleep === null, 5);
  const awake = await browser.run(() => ({ hearts: player.hearts, hasSword: player.hasSword,
    things: player.meat + player.dandelions, pets: followingPets().length,
    way: Math.hypot(player.x - START.x, player.z - START.z),
    isDark: document.body.classList.contains('asleep') }));
  check('she wakes up at the start with five hearts', awake.hearts === 5 && awake.way < 1
    && !awake.isDark, `${awake.hearts} hearts, ${awake.way.toFixed(1)} m from the start`);
  check('but everything she had is gone', !awake.hasSword && awake.things === 0
    && awake.pets === 0);

  // Nobody walks through a creature
  const passed = [];
  for (const name of ['Pferd', 'Sternmonster', 'Antennenmonster', 'Fleischfressende Pflanze',
    'Puschel', 'Dunkeldino', 'T-Rex']) {
    await browser.run(blockHerWay, name);
    await browser.hold('KeyW');
    await browser.playUntil(() => {
      tester.nearest = Math.min(tester.nearest, distanceToBody(tester.guard, player.x, player.z));
      return false;
    }, 3);
    await browser.release('KeyW');
    const nearest = await browser.run(() => tester.nearest);
    if (nearest < 0.34 || nearest > 1) {
      passed.push(`${name} ${nearest.toFixed(2)} m`);
    }
  }
  check('she cannot walk through creatures', passed.length === 0, passed.join(', '));

  // A T-Rex runs after her, but not for ever and not out of its area
  await browser.run(() => {
    tester.guard.isHidden = true;
    tester.rex = tester.all('T-Rex').find((one) => one.fallen === null && one !== tester.guard);
    const { rex } = tester;
    Object.assign(rex, { x: rex.homeX, z: rex.homeZ, y: groundHeight(rex.homeX, rex.homeZ),
      restUntil: 0, huntTime: 0 });
    rex.trex.nextBite = game.time + 1000;
    tester.put(rex.homeX + 8, rex.homeZ);
    tester.farthest = 0;
    tester.start = game.time;
  });
  const givesUp = await browser.playUntil(stayAhead, 20, true);
  const patience = await browser.run(() => game.time - tester.start);
  check('a T-Rex gives up after some seconds', givesUp && patience > 5 && patience < 13,
    `${patience.toFixed(1)} s`);
  await browser.playUntil(stayAhead, 60, false);
  const farthest = await browser.run(() => tester.farthest);
  check('it never leaves its area', farthest > 60 && farthest < 140,
    `at most ${farthest.toFixed(0)} m from its home`);
};
