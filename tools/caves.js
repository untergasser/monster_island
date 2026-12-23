#!/usr/bin/env node
/*
 * Checks the caves after a change of the island: is there rock above every tunnel, and can one walk
 * in? Needs Node.js 18 or newer, nothing to install.
 *
 *     node tools/caves.js
 */
'use strict';

const { CAVES, groundHeight, floorAt } = require('../island.js');

const LEAST_ROCK = 2;         // meters of rock above the roof
let problems = 0;

for (const cave of CAVES) {
  let least = Infinity;
  let where = null;
  const total = cave.lengths.at(-1);
  for (let i = 0; i < cave.points.length - 1; i += 1) {
    const [ax, az, , roof] = cave.points[i];
    const [bx, bz] = cave.points[i + 1];
    for (let part = 0; part <= 1; part += 0.1) {
      const along = cave.lengths[i] + part * (cave.lengths[i + 1] - cave.lengths[i]);
      const isNearOpening = along < 4 || (cave.isOpenAtEnd && along > total - 4);
      const x = ax + part * (bx - ax);
      const z = az + part * (bz - az);
      const floor = cave.floors[i] + part * (cave.floors[i + 1] - cave.floors[i]);
      const rock = groundHeight(x, z) - floor - roof;
      if (!isNearOpening && rock < least) {
        least = rock;
        where = [Math.round(x), Math.round(z), Math.round(along)];
      }
    }
  }

  // Walking in: from 6 m in front of every opening along the middle line
  const openings = [[cave.points[0], cave.points[1]]];
  if (cave.isOpenAtEnd) {
    openings.push([cave.points.at(-1), cave.points.at(-2)]);
  }
  let biggestStep = 0;
  let isInside = true;
  for (const [[x0, z0], [x1, z1]] of openings) {
    const way = Math.hypot(x1 - x0, z1 - z0);
    let y = groundHeight(x0 - (6 * (x1 - x0)) / way, z0 - (6 * (z1 - z0)) / way);
    let isInsideHere = false;
    for (let step = -6; step <= 20; step += 0.5) {
      const ground = floorAt(x0 + (step * (x1 - x0)) / way, y, z0 + (step * (z1 - z0)) / way);
      biggestStep = Math.max(biggestStep, Math.abs(ground.height - y));
      y = ground.height;
      isInsideHere = isInsideHere || ground.cave !== null;
    }
    isInside = isInside && isInsideHere;
  }

  const isOk = least >= LEAST_ROCK && biggestStep < 1 && isInside;
  problems += isOk ? 0 : 1;
  console.log(`${isOk ? 'ok    ' : 'PROBLEM'} ${cave.name}: ${Math.round(total)} m long, `
    + `floor ${cave.floors[0].toFixed(1)} to ${cave.floors.at(-1).toFixed(1)} m, `
    + `least rock above ${least.toFixed(1)} m at ${where}, biggest step walking in `
    + `${biggestStep.toFixed(2)} m, ${isInside ? 'inside after every opening' : 'not inside'}`);
}
process.exitCode = problems > 0 ? 1 : 0;
