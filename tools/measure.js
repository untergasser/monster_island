#!/usr/bin/env node
/*
 * Measures whether the game stays fluid: how long the island takes to be built, how long a picture
 * takes while the player runs, and how much the graphics card must draw in the widest views while
 * the volcano erupts. And it looks whether the water of the river lies in its bed. Needs Node.js 18
 * or newer and Chrome or Chromium, nothing to install.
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

/** Where she runs, and in which direction: [name, x, z, heading]. */
const RUNS = [
  ['on the field at the start', 30, 1095, Math.PI],
  ['through the forest', -350, 150, 0.8],
  ['through the jungle', 760, 380, 1.6],
  ['below the volcano', -380, -330, 2.5],
];
const RUN_TIME = 10;          // seconds

/** From these places one looks in all directions: from a grid over the whole island, and from
    where especially many things are to be seen. */
const GRID = 250;             // meters between two places of the grid
const SPECIAL_PLACES = [[30, 1095], [30, 960], [376, -784], [-640, -442]];

/** In the page: from now on the graphics card does nothing, but everything is still counted. */
function stopDrawing() {
  const gl = renderer.getContext();
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced',
    'drawElementsInstanced']) {
    gl[name] = () => {};
  }
}

/** In the page: she runs for some seconds. How long do the pictures take, in milliseconds? */
function timeRun(x, z, heading, seconds) {
  tester.put(x, z, heading);
  tester.playUntil(() => false, 2);               // until everything around her is there
  tester.draw();                                  // the first drawing takes much longer
  keysDown.add('KeyW');
  keysDown.add('ShiftLeft');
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
    away from her as possible. Nothing, if the place is in the sea. */
function lookAround(x, z) {
  if (groundHeight(x, z) < 0) {
    return [];
  }
  tester.put(x, z);
  volcano.userData.eruptionLeft = 10;             // the eruption goes on
  tester.playUntil(() => false, 0.1);             // until the camera is behind her
  const views = [];
  for (let k = 0; k < 6; k += 1) {
    Object.assign(view, { angle: (k / 6) * Math.PI * 2, pitch: 0.15, wanted: 22, distance: 22 });
    tester.nextPicture();
    // Trees and grass are sorted for this place at once, not little by little
    while (nature.userData.work.length > 0) {
      nature.userData.work.shift()();
    }
    tester.draw();
    const { triangles, calls } = renderer.info.render;
    views.push({ x, z, angle: view.angle, triangles, drawings: calls });
  }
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
  for (const [name, x, z, heading] of RUNS) {
    const { usual, most, longest } = await browser.run(timeRun, x, z, heading, RUN_TIME);
    console.log(`running ${name}: usually ${usual.toFixed(1)} ms per picture, 99 of 100 below `
      + `${most.toFixed(1)} ms, the longest ${longest.toFixed(1)} ms`);
  }

  const places = [...SPECIAL_PLACES];
  for (let x = -1250; x <= 1250; x += GRID) {
    for (let z = -1250; z <= 1250; z += GRID) {
      places.push([x, z]);
    }
  }
  const views = [];
  await browser.run(() => {
    volcano.userData.nextEruption = game.time;
    tester.playUntil(() => false, 15);            // until the cloud of ash is as large as ever
  });
  for (const [x, z] of places) {
    views.push(...await browser.run(lookAround, x, z));
  }
  const describe = ({ x, z, angle, triangles, drawings }) =>
    `${whole(triangles)} triangles, ${drawings} drawings at ${x}, ${z}, angle ${angle.toFixed(1)}`;
  views.sort((a, b) => b.triangles - a.triangles);
  tell(views[0].triangles <= MOST_TRIANGLES, `most triangles of ${views.length} views: `
    + describe(views[0]));
  views.sort((a, b) => b.drawings - a.drawings);
  tell(views[0].drawings <= MOST_DRAWINGS, `most drawings: ${describe(views[0])}`);

  const floating = await browser.run(measureRiver);
  tell(floating === 0, `the river floats above its banks on ${whole(floating)} m`);
  tell(browser.problems.length === 0, `the console is empty ${browser.problems.join('\n')}`);
  await browser.close();
  process.exitCode = problems > 0 ? 1 : 0;
}

measure();
