#!/usr/bin/env node
/*
 * Plays the game in a Chrome without a window, and checks whether the player, the monsters and the
 * controls do what they should. Needs Node.js 18 or newer and Chrome or Chromium, nothing to
 * install.
 *
 *     node tools/test.js                 all tests of the folder tools/tests
 *     node tools/test.js trex pause      only these
 *
 * A test is a function (browser, check): it plays with the methods of browser (see browser.js) and
 * tells its results with check(what, isOk, detail).
 */
'use strict';

const { readdirSync } = require('node:fs');
const { cpus } = require('node:os');
const path = require('node:path');
const { openGame } = require('./browser.js');

const FOLDER = path.join(__dirname, 'tests');
// So many tests run at the same time, each in its own browser, which needs about 600 MB
const AT_ONCE = Math.max(1, Math.min(3, Math.floor(cpus().length / 2)));
const LONGEST_TEST = 120;     // seconds: a test that takes longer hangs

const started = Date.now();
let checks = 0;
let failed = 0;

/** Runs a test in a browser of its own and writes its results. */
async function runTest(name) {
  const lines = [];
  const check = (what, isOk, detail = '') => {
    checks += 1;
    failed += isOk ? 0 : 1;
    lines.push(`  ${isOk ? 'ok  ' : 'FAIL'}  ${what}${detail === '' ? '' : `: ${detail}`}`);
  };
  let browser = null;
  let timer = null;
  try {
    const play = require(path.join(FOLDER, `${name}.js`));
    browser = await openGame();
    const tooLong = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('it takes too long')), LONGEST_TEST * 1000);
    });
    await Promise.race([play(browser, check), tooLong]);
    await browser.draw();
    const problems = browser.problems.slice(0, 3).map((text) => text.slice(0, 400));
    check('the console stays empty', problems.length === 0, problems.join('\n'));
  } catch (error) {
    check('the test comes to its end', false, error.message);
  }
  clearTimeout(timer);
  await browser?.close();
  console.log(`${name}\n${lines.join('\n')}`);
}

async function runAll(names) {
  const waiting = [...names];
  const runNext = async () => {
    while (waiting.length > 0) {
      await runTest(waiting.shift());
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, runNext));
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`\n${names.length} tests, ${checks} checks, ${failed} failed, ${seconds} s`);
  process.exitCode = failed > 0 ? 1 : 0;
}

const all = readdirSync(FOLDER).map((file) => path.basename(file, '.js'));
const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !all.includes(name));
if (unknown.length > 0) {
  console.log(`There is no test ${unknown.join(', ')}. There are: ${all.join(', ')}`);
  process.exitCode = 1;
} else {
  runAll(wanted.length > 0 ? wanted : all);
}
