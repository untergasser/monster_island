/*
 * The airplane (plane.js): getting in, starting, curves, landing on the runway, and crashes, which
 * do no harm. Nobody attacks her in it. How it flies with fingers is in touch.js.
 */
'use strict';

/** In the page: she sits in the airplane, which already flies. values: where and how. */
function flyAt(values) {
  const { plane } = tester;
  Object.assign(plane, { isRolling: false, hasHint: true, nose: 0, tilt: 0, gas: 1, speed: 35,
    ...values });
  player.plane = plane;
  sitInPlane(plane);
}

/** In the page, for every picture: she comes down to the runway as a player would do it, and takes
    the gas away above it. Tells when the wheels are on the ground. */
function comeDown() {
  const { plane } = player;
  if (plane === null) {
    return true;                                  // a crash
  }
  const toRunway = Math.max(0, Math.abs(plane.x - RUNWAY.x) - RUNWAY.halfWidth);
  keysDown.clear();
  if (plane.y > RUNWAY.level + 2 + 0.12 * toRunway) {
    keysDown.add('ShiftLeft');
  }
  if (toRunway === 0) {
    keysDown.add('KeyS');
  }
  return plane.isRolling;
}

/** In the page, for every picture until the crash: remembers where the airplane was. */
function flyOnUntilCrash() {
  if (player.plane !== null) {
    tester.lastPlace = { x: player.x, z: player.z };
  }
  return player.plane === null;
}

module.exports = async (browser, check) => {
  const look = () => browser.run(() => {
    const { x, y, z, speed, nose, tilt, heading, isRolling } = tester.plane;
    return { x, y, z, speed, nose, tilt, heading, isRolling, isIn: player.plane !== null,
      height: y - Math.max(0, groundHeight(x, z)), text: byId('place').textContent };
  });
  const tell = ({ height, speed }) => `${height.toFixed(1)} m high, ${speed.toFixed(1)} m/s`;

  // It stands on the runway. She cannot walk through it, and with the space key she gets in
  await browser.run(() => {
    [tester.plane] = tester.all('Flugzeug');
    tester.put(tester.plane.x, tester.plane.z - 4, 0);
  });
  await browser.hold('KeyW');
  await browser.play(2);
  await browser.release('KeyW');
  const beside = await browser.run(() => tester.plane.z - player.z);
  const parked = await look();
  check('it stands on the runway, and she cannot walk through it',
    Math.abs(parked.height) < 0.01 && parked.z === 1143 && beside > 0.9 && beside < 2,
    `she stops ${beside.toFixed(1)} m beside it`);
  await browser.press('Space');
  await browser.play(0.2);
  const inside = await look();
  check('with the space key she gets in, and is told what to do', inside.isIn
    && inside.text.startsWith('W:'), inside.text);

  // The start: gas, and at 16 meters per second the space key
  await browser.hold('KeyW');
  await browser.play(0.3);
  await browser.hold('Space');
  await browser.play(1.2);
  const rolling = await look();
  check('too slow it does not take off', rolling.isRolling && rolling.speed > 3
    && rolling.speed < 16, tell(rolling));
  const isUp = await browser.playUntil(() => !player.plane.isRolling, 8);
  const lifting = await look();
  check('fast enough it takes off', isUp && lifting.speed >= 16 && lifting.x < 250
    && lifting.text.startsWith('Leertaste'), tell(lifting));
  await browser.play(8);
  await browser.release('Space');
  await browser.release('KeyW');
  await browser.play(2);
  const high = await look();
  await browser.play(4);
  const later = await look();
  check('it climbs, and without a key it flies straight on', high.height > 60
    && Math.abs(later.y - high.y) < 5 && Math.abs(later.heading - high.heading) < 0.01,
  `${tell(high)} -> ${tell(later)}`);

  // Curves, and looking around
  await browser.hold('KeyD');
  await browser.play(3);
  await browser.release('KeyD');
  const right = await look();
  await browser.draw();
  await browser.hold('KeyA');
  await browser.play(4);
  await browser.release('KeyA');
  const left = await look();
  await browser.play(3);
  const level = await look();
  check('D and A fly curves to the right and to the left', right.heading < later.heading - 0.7
    && right.tilt > 0.7 && left.heading > right.heading + 0.7 && left.tilt < -0.7
    && Math.abs(level.tilt) < 0.05, `headings ${later.heading.toFixed(1)}, `
    + `${right.heading.toFixed(1)}, ${left.heading.toFixed(1)}`);
  const viewBefore = await browser.run(() => view.angle);
  await browser.hold('ArrowLeft');
  await browser.play(1);
  await browser.release('ArrowLeft');
  const viewAfter = await browser.run(() => view.angle);
  const onward = await look();
  check('one can look around while it flies on', viewAfter - viewBefore > 1.5
    && Math.abs(onward.heading - level.heading) < 0.05);

  // Landing from both sides, 20 meters above the runway at first
  for (const [side, x, heading] of [['west', -130, Math.PI / 2], ['east', 510, -Math.PI / 2]]) {
    await browser.run(flyAt, { x, y: 34.4, z: 1143, heading, speed: 24, gas: 0.25 });
    await browser.playUntil(comeDown, 40);
    const landed = await look();
    check(`it lands on the runway from the ${side}`, landed.isIn && landed.isRolling
      && landed.x > 72 && landed.x < 308, `at ${landed.x.toFixed(0)}, ${tell(landed)}`);
  }
  await browser.run(() => keysDown.clear());
  await browser.hold('KeyS');
  await browser.playUntil(() => player.plane.speed === 0, 10);
  await browser.release('KeyS');
  const stopped = await look();

  // Two monsters come near while she still sits in it, then she gets out. Meanwhile they may have
  // walked away or fought each other: so they come near once more
  const bringMonsters = () => browser.run(() => {
    const { x, z } = tester.plane;
    const monsters = ['T-Rex', 'Antennenmonster'].map((name) =>
      tester.all(name).find((one) => one.fallen === null));
    monsters.forEach((monster, number) => {
      const aside = [7, 12][number];
      Object.assign(monster, { x, z: z + aside, y: groundHeight(x, z + aside), homeX: x,
        homeZ: z + aside });
    });
    tester.heal();
  });
  await bringMonsters();
  await browser.play(12);
  const hitsInside = await browser.run(() => tester.hits.length);
  await bringMonsters();
  await browser.press('Space');
  await browser.play(0.1);
  const outside = await browser.run(() => ({ isIn: player.plane !== null,
    way: Math.hypot(player.x - tester.plane.x, player.z - tester.plane.z) }));
  check('S brakes, and when it stands she gets out', stopped.speed === 0 && !outside.isIn
    && outside.way < 3, `${outside.way.toFixed(1)} m beside it`);
  const isHit = await browser.playUntil(() => tester.hits.length > 0, 20);
  check('nobody attacks her in it, but beside it', hitsInside === 0 && isHit);

  // After a crash she is where it came down and has lost nothing. The airplane is on its runway
  const crashes = [
    ['into a mountain', { x: 376, y: 130, z: -500, heading: Math.PI }],
    ['onto the ground', { x: -200, y: 80, z: 700, heading: 0, nose: -0.5 }],
    ['into the sea', { x: 100, y: 12, z: 1500, heading: 0, nose: -0.4 }],
  ];
  for (const [where, values] of crashes) {
    await browser.run(() => {
      tester.heal();
      Object.assign(player, { hearts: 4, hasSword: true, meat: 2, dandelions: 3 });
    });
    await browser.run(flyAt, values);
    if (values.nose !== undefined) {
      await browser.hold('ShiftLeft');
    }
    const hasCrashed = await browser.playUntil(flyOnUntilCrash, 14);
    await browser.release('ShiftLeft');
    await browser.play(2.5);
    const her = await browser.run(() => ({ hearts: player.hearts, hasSword: player.hasSword,
      meat: player.meat, dandelions: player.dandelions, isSwimming: player.isSwimming,
      isOnGround: player.isOnGround,
      way: Math.hypot(player.x - tester.lastPlace.x, player.z - tester.lastPlace.z) }));
    const plane = await look();
    check(`a crash ${where}: she ${her.isSwimming ? 'swims' : 'stands'} there`, hasCrashed
      && her.way < 8 && her.isOnGround && her.isSwimming === (where === 'into the sea'),
    `${her.way.toFixed(1)} m beside it`);
    check('she has lost nothing, and it is on its runway', her.hearts === 4 && her.hasSword
      && her.meat === 2 && her.dandelions === 3 && plane.x === parked.x && plane.z === parked.z);
  }

  // Far out it turns back, without gas it glides down, and left alone it comes back
  await browser.run(flyAt, { x: 1900, y: 120, z: 200, heading: Math.PI / 2, speed: 42 });
  await browser.run(() => { tester.farthest = 0; });
  await browser.playUntil(() => {
    tester.farthest = Math.max(tester.farthest, Math.hypot(player.x, player.z));
    return false;
  }, 25);
  const [farthest, now] = await browser.run(() => [tester.farthest, Math.hypot(player.x,
    player.z)]);
  check('far out over the sea it turns back', farthest < 2300 && now < farthest - 200,
    `at most ${farthest.toFixed(0)} m from the middle, then ${now.toFixed(0)} m`);
  await browser.run(flyAt, { x: 0, y: 100, z: 1500, heading: 0, gas: 0 });
  await browser.play(12);
  const gliding = await look();
  await browser.play(5);
  const lower = await look();
  const sinks = (gliding.y - lower.y) / 5;
  check('without gas it glides down slowly', lower.isIn && sinks > 1 && sinks < 5,
    `${sinks.toFixed(1)} m per second`);
  await browser.run(() => {
    Object.assign(tester.plane, { x: -300, y: groundHeight(-300, 600), z: 600, isRolling: true,
      speed: 0 });
    tester.put(START.x, START.z);
  });
  await browser.play(5);
  const waiting = await look();
  await browser.run(() => { tester.plane.usedAt = game.time - PLANE_LOST; });
  await browser.play(1);
  const back = await look();
  check('left alone somewhere, it is on its runway again later', waiting.x === -300
    && back.x === parked.x, `${waiting.x.toFixed(0)} -> ${back.x.toFixed(0)}`);
};
