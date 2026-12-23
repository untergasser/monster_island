#!/usr/bin/env node
/*
 * Measures whether the game stays fluid: how long the island takes to be built, how long a picture
 * takes while the player runs or flies, and how much the graphics card must draw in the widest
 * views from the ground and from the airplane while the volcano erupts. And it looks whether the
 * water of the river lies in its bed. Needs Node.js 18 or newer and Chrome or Chromium, nothing to
 * install.
 *
 *     node tools/measure.js
 *
 * The times are only the work of the processor, without the graphics card. They depend on the
 * computer: compare them only with others from the same one. The longest picture is mostly one in
 * which something is drawn for the first time.
 */
'use strict';

const { openGame } = require('./browser.js');

// The limits for iPads, see CLAUDE.md
const MOST_TRIANGLES = 1100000;
const MOST_DRAWINGS = 160;

/** Where she runs, and in which direction: [name, x, z, heading], and where she flies: with the
    height above the ground at the end. */
const RUNS = [
  ['running on the meadow at the start', 30, 1095, Math.PI],
  ['running through the forest', -350, 150, 0.8],
  ['running through the jungle', 760, 380, 1.6],
  ['running below the volcano', -380, -330, 2.5],
  ['flying low over the forest', -100, 700, 3.4, 35],
  ['flying high over the lakes', 100, 700, 3, 160],
];
const RUN_TIME = 10;          // seconds

/** From these places one looks in all directions: from a grid over the whole island, and from
    where especially many things are to be seen. */
const GRID = 250;             // meters between two places of the grid
const SOUTH_EAST = 1250;      // it goes so far to the east, the south and the west ...
const NORTH = -1750;          // ... and to here in the north, behind the mountains
const SPECIAL_PLACES = [[30, 1095], [30, 960], [310, -895], [500, -1270], [-640, -442]];

/** The same from the airplane: so many meters above a wider grid, which reaches over the sea. */
const FLIGHT_GRID = 500;
const FLIGHT_HEIGHTS = [50, 200, 450];

/** In the page: from now on the graphics card does nothing, but everything is still counted. */
function stopDrawing() {
  const gl = renderer.getContext();
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced',
    'drawElementsInstanced']) {
    gl[name] = () => {};
  }
}

/** In the page: helps the other functions there. She flies at a place, so high above the ground. */
function defineFlight() {
  tester.fly = (x, z, heading, height) => {
    const [plane] = tester.all('Flugzeug');
    tester.put(x, z, heading);
    Object.assign(plane, { x, z, y: Math.max(0, groundHeight(x, z)) + height, heading, nose: 0,
      tilt: 0, gas: 1, speed: 40, isRolling: false, hasHint: true });
    player.plane = plane;
    sitInPlane(plane);
  };
}

/** In the page: she runs or flies for some seconds. How long do the pictures take, in
    milliseconds? */
function timeRun(x, z, heading, height, seconds) {
  tester.put(x, z, heading);
  if (height > 0) {
    tester.fly(x, z, heading, height);
  }
  tester.playUntil(() => false, 2);               // until everything around her is there
  tester.draw();                                  // the first drawing takes much longer
  keysDown.add('KeyW');
  if (height === 0) {
    keysDown.add('ShiftLeft');
  }
  const times = [];
  for (let k = 0; k < seconds * 60; k += 1) {
    const start = performance.now();
    tester.nextPicture();
    tester.draw();
    times.push(performance.now() - start);
  }
  keysDown.clear();
  times.sort((a, b) => a - b);
  const slowest = Math.floor(times.length * 0.99);
  return { usual: times[Math.floor(times.length / 2)], most: times[slowest],
    longest: times.at(-1) };
}

/** In the page: what must be drawn from this place in six directions, with the camera as far
    away from her as possible. height: 0 on foot, else so high above the ground in the airplane.
    Nothing, if she would stand in the sea. */
function lookAround(x, z, height) {
  if (height === 0 && groundHeight(x, z) < 0) {
    return [];
  }
  tester.put(x, z);
  volcano.userData.eruptionLeft = 10;             // the eruption goes on
  tester.playUntil(() => false, 0.1);             // until the camera is behind her
  const views = [];
  for (let k = 0; k < 6; k += 1) {
    const angle = (k / 6) * Math.PI * 2;
    if (height > 0) {
      tester.fly(x, z, angle, height);
    }
    Object.assign(view, { angle, pitch: 0.15, wanted: 22, distance: 22 });
    tester.nextPicture();
    // Trees and grass are sorted for this place at once, not little by little
    while (nature.userData.work.length > 0) {
      nature.userData.work.shift()();
    }
    tester.draw();
    const { triangles, calls } = renderer.info.render;
    views.push({ x, z, height, angle, triangles, drawings: calls });
  }
  player.plane = null;
  return views;
}

/** In the page: on how many meters does the river lie higher than one of its banks? Beside it
    the ground must be higher than the water, but not at the lakes and at the sea. */
function measureRiver() {
  let floating = 0;
  for (let i = 1; i < RIVER.length; i += 1) {
    const [ax, az] = RIVER[i - 1];
    const [bx, bz] = RIVER[i];
    const length = Math.hypot(bx - ax, bz - az);
    const x = (ax + bx) / 2;
    const z = (az + bz) / 2;
    const river = riverAt(x, z);
    if (river.level < 1 || outsideOfLakes(x, z) < LAKE_EDGE) {
      continue;
    }
    const bankOn = (side) => {
      const out = side * (river.width / 2 + 3);
      return groundHeight(x - ((bz - az) / length) * out, z + ((bx - ax) / length) * out);
    };
    if (Math.min(bankOn(-1), bankOn(1)) < river.level) {
      floating += length;
    }
  }
  return floating;
}

const whole = (number) => Math.round(number).toLocaleString('en');

async function measure() {
  let problems = 0;
  const tell = (isOk, text) => {
    problems += isOk ? 0 : 1;
    console.log(`${isOk ? 'ok     ' : 'PROBLEM'} ${text}`);
  };
  const browser = await openGame(960, 600);
  const ready = await browser.run(() =>
    performance.getEntriesByType('navigation')[0].domContentLoadedEventStart);
  console.log(`the island is built after ${(ready / 1000).toFixed(1)} s`);
  await browser.run(stopDrawing);
  await browser.run(defineFlight);
  for (const [name, x, z, heading, height = 0] of RUNS) {
    const { usual, most, longest } = await browser.run(timeRun, x, z, heading, height, RUN_TIME);
    console.log(`${name}: usually ${usual.toFixed(1)} ms per picture, 99 of 100 below `
      + `${most.toFixed(1)} ms, the longest ${longest.toFixed(1)} ms`);
  }

  const places = SPECIAL_PLACES.map(([x, z]) => [x, z, 0]);
  for (let x = -SOUTH_EAST; x <= SOUTH_EAST; x += GRID) {
    for (let z = NORTH; z <= SOUTH_EAST; z += GRID) {
      places.push([x, z, 0]);
    }
  }
  for (let x = -1500; x <= 1500; x += FLIGHT_GRID) {
    for (let z = -2000; z <= 1500; z += FLIGHT_GRID) {
      for (const height of FLIGHT_HEIGHTS) {
        places.push([x, z, height]);
      }
    }
  }
  const views = [];
  await browser.run(() => {
    volcano.userData.nextEruption = game.time;
    tester.playUntil(() => false, 15);            // until the cloud of ash is as large as ever
  });
  for (const [x, z, height] of places) {
    views.push(...await browser.run(lookAround, x, z, height));
  }
  const describe = ({ x, z, height, angle, triangles, drawings }) => `${whole(triangles)} `
    + `triangles, ${drawings} drawings at ${x}, ${z}, ${height} m high, angle ${angle.toFixed(1)}`;
  for (const [name, list] of [['the ground', views.filter((one) => one.height === 0)],
    ['the airplane', views.filter((one) => one.height > 0)]]) {
    list.sort((a, b) => b.triangles - a.triangles);
    tell(list[0].triangles <= MOST_TRIANGLES, `most triangles of ${list.length} views from `
      + `${name}: ${describe(list[0])}`);
    list.sort((a, b) => b.drawings - a.drawings);
    tell(list[0].drawings <= MOST_DRAWINGS, `most drawings from ${name}: ${describe(list[0])}`);
  }

  const floating = await browser.run(measureRiver);
  tell(floating === 0, `the river floats above its banks on ${whole(floating)} m`);
  tell(browser.problems.length === 0, `the console is empty ${browser.problems.join('\n')}`);
  await browser.close();
  process.exitCode = problems > 0 ? 1 : 0;
}

measure();
