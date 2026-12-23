/*
 * Opens the game in a Chrome without a window, for the tests and the measurements. They decide
 * when the next picture comes: so the game runs much faster than a clock, and every run is the
 * same. Needs Node.js 18 or newer and Chrome or Chromium, nothing to install. If Chrome is not
 * found, put its path into the environment variable CHROME.
 *
 * The functions given to run() and playUntil() work in the page of the game. They can use its
 * names, like player and creatures, and the helpers of preparePage(), but no names of the file in
 * which they are written: what they need from there is given to them as values.
 */
'use strict';

const { spawn, spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const PAGE = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const LONGEST_START = 60;     // seconds until the island must be there

/** The first of these programs that is there is used. */
const PROGRAMS = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium',
  'chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];

const CHROME_OPTIONS = [
  '--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
  // Drawing without a graphics card: slower, but it works on every computer
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
];

/** Chrome writes this only because it draws without a graphics card. */
const HARMLESS = ['GPU stall due to ReadPixels', 'Automatic fallback to software WebGL'];

/** The keys that the tests press: what a key writes, and its number. */
const KEYS = {
  KeyA: ['a', 65], KeyD: ['d', 68], KeyE: ['e', 69], KeyF: ['f', 70], KeyH: ['h', 72],
  KeyM: ['m', 77], KeyP: ['p', 80], KeyS: ['s', 83], KeyW: ['w', 87], Space: [' ', 32],
  ShiftLeft: ['Shift', 16], Escape: ['Escape', 27], ArrowLeft: ['ArrowLeft', 37],
  ArrowUp: ['ArrowUp', 38],
};


// ----- In the page of the game -----

/** Works in the page before the game is loaded. The game asks for its next picture as always, but
    gets it only when a test wants it. The tests find their helpers in the object tester. */
function preparePage() {
  const wanted = [];                    // the functions that want to draw the next picture
  let clock = 0;                        // milliseconds, as the game sees them
  const askChrome = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (draw) => wanted.push(draw);
  // Chrome itself goes on drawing, else it would hold back the moves of mouse and fingers
  const goOn = () => askChrome(goOn);
  goOn();
  // A real game controller on this computer must not play along, only those a test pretends
  navigator.getGamepads = () => [];
  for (const type of ['gamepadconnected', 'gamepaddisconnected']) {
    window.addEventListener(type, (event) => {
      if (event.isTrusted) {
        event.stopImmediatePropagation();
      }
    });
  }

  window.tester = {
    pictures: 0,                        // so many pictures the game wanted to draw
    hits: [],                           // what has hit the player since heal(): 'bite', 'claw', ...

    /** After the island is built: begins to play. */
    begin() {
      const reallyDraw = renderer.render.bind(renderer);
      tester.draw = () => reallyDraw(scene, camera);
      renderer.render = () => { tester.pictures += 1; };
      const reallyHit = hitPlayer;
      hitPlayer = (time, type) => {
        tester.hits.push(type);
        reallyHit(time, type);
      };
      document.getElementById('start').click();
    },

    /** The game goes on by one picture, 1/60 second later than the last one. */
    nextPicture() {
      clock += 1000 / 60;
      for (const draw of wanted.splice(0)) {
        draw(clock);
      }
    },

    /** The game goes on until isDone() is true, at most so many seconds. Tells whether it came
        true. */
    playUntil(isDone, seconds) {
      for (let k = 0; k < seconds * 60; k += 1) {
        tester.nextPicture();
        if (isDone()) {
          return true;
        }
      }
      return false;
    },

    /** Waits until Chrome has passed on what mouse, fingers or a new window size did. */
    settle() {
      return new Promise((resolve) => askChrome(() => askChrome(resolve)));
    },

    /** The player stands on the ground at x, z and looks in a direction. */
    put(x, z, heading = player.heading) {
      Object.assign(player, { x, z, y: groundHeight(x, z), heading, speed: 0, fallSpeed: 0,
        isOnGround: true, pushX: 0, pushZ: 0, flung: null, caught: null, riding: null, boat: null,
        plane: null, dive: null, dizzy: 0 });
      view.angle = heading;
    },

    /** She stands so many meters in front of a creature and looks at it. */
    standBefore(creature, distance) {
      tester.put(creature.x + Math.sin(creature.heading) * distance,
        creature.z + Math.cos(creature.heading) * distance, creature.heading + Math.PI);
    },

    /** She has all hearts again, and no hit is remembered. */
    heal() {
      player.hearts = 5;
      for (const type of Object.keys(player.hits)) {
        player.hits[type] = [];
      }
      tester.hits = [];
      showHearts();
    },

    /** All creatures of a kind. */
    all(name) {
      return creatures.filter((creature) => creature.kind.name === name);
    },

    /** Only these kinds of creatures stay on the island, so that no other one gets in the way. */
    keepOnly(...names) {
      for (let k = creatures.length - 1; k >= 0; k -= 1) {
        if (!names.includes(creatures[k].kind.name)) {
          creatures[k].figure.visible = false;
          creatures.splice(k, 1);
        }
      }
    },

    /** The nearest flat and dry place to x, z with nothing in the way so many meters around it.
        isAllowed(x, z): what else must be true there. */
    openPlaceNear(x, z, room, isAllowed = onLand) {
      for (let away = 0; away < 300; away += 3) {
        for (let k = 0; k < 24; k += 1) {
          const angle = (k / 24) * Math.PI * 2;
          const place = { x: x + Math.cos(angle) * away, z: z + Math.sin(angle) * away };
          if (isOpenPlace(place, room) && isAllowed(place.x, place.z)) {
            return place;
          }
        }
      }
      throw new Error(`no open place near ${x}, ${z}`);
    },
  };

  function isOpenPlace({ x, z }, room) {
    for (let k = 0; k < 8; k += 1) {
      const angle = (k / 8) * Math.PI * 2;
      const sideX = x + Math.cos(angle) * room;
      const sideZ = z + Math.sin(angle) * room;
      if (!isDry(sideX, sideZ, 1) || steepness(sideX, sideZ) > 0.12) {
        return false;
      }
    }
    return !pushOutOfObstacles({ x, z, y: groundHeight(x, z) }, room).isHit;
  }
}


// ----- Talking to Chrome -----

let program = null;                     // the Chrome of this computer, see findChrome()

function findChrome() {
  if (program === null) {
    program = PROGRAMS.find((name) => name !== undefined
      && spawnSync(name, ['--version']).status === 0);
  }
  if (program === undefined) {
    throw new Error('Chrome was not found. Put its path into the environment variable CHROME.');
  }
  return program;
}

/** Sends commands to Chrome and receives its answers and news. Each one is JSON and ends with a
    zero character ("Chrome DevTools Protocol"). */
class ChromeLine {
  constructor(chrome) {
    const [, , , toChrome, fromChrome] = chrome.stdio;
    this.toChrome = toChrome;
    this.waiting = new Map();           // the number of a command: who waits for its answer
    this.count = 0;
    this.onNews = () => {};
    let rest = '';
    fromChrome.setEncoding('utf8');
    fromChrome.on('data', (text) => {
      const messages = (rest + text).split('\0');
      rest = messages.pop();            // the last one is not complete yet
      for (const message of messages) {
        this.receive(JSON.parse(message));
      }
    });
    toChrome.on('error', () => {});     // Chrome has ended, see giveUp()
    chrome.on('exit', () => this.giveUp());
  }

  send(method, params = {}, sessionId = undefined) {
    this.count += 1;
    const id = this.count;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.toChrome.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    });
  }

  receive(message) {
    const waiter = this.waiting.get(message.id);
    if (waiter === undefined) {
      this.onNews(message);
      return;
    }
    this.waiting.delete(message.id);
    if (message.error) {
      waiter.reject(new Error(message.error.message));
    } else {
      waiter.resolve(message.result);
    }
  }

  /** Chrome has ended: nobody will get an answer any more. */
  giveUp() {
    for (const { reject } of this.waiting.values()) {
      reject(new Error('Chrome has ended'));
    }
    this.waiting.clear();
  }
}


// ----- Playing -----

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** The game in its browser: the tests play it with these methods. problems: what the console of
    the browser says, it must stay empty. */
class Browser {
  constructor() {
    const chrome = findChrome();
    this.profile = mkdtempSync(path.join(tmpdir(), 'monster_island_'));
    // detached: Chrome and its helpers become a group that can be stopped together. TMPDIR: what
    // they put aside goes into the profile too, which close() deletes
    this.chrome = spawn(chrome, [...CHROME_OPTIONS, `--user-data-dir=${this.profile}`,
      'about:blank'], { detached: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
      env: { ...process.env, TMPDIR: this.profile } });
    this.hasEnded = new Promise((resolve) => this.chrome.on('exit', resolve));
    this.line = new ChromeLine(this.chrome);
    this.line.onNews = (news) => this.readNews(news);
    this.session = undefined;
    this.problems = [];
    this.mouseTime = 0;
  }

  /** Loads the game and waits until the island is built. */
  async load(width, height) {
    let target;
    while (target === undefined) {
      const { targetInfos } = await this.line.send('Target.getTargets');
      target = targetInfos.find((info) => info.type === 'page');
    }
    const { sessionId } = await this.line.send('Target.attachToTarget',
      { targetId: target.targetId, flatten: true });
    this.session = sessionId;
    await this.send('Runtime.enable');
    await this.send('Log.enable');
    await this.send('Page.enable');
    await this.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${preparePage})()` });
    await this.setWindow(width, height, false);
    await this.send('Page.navigate', { url: PAGE });
    const end = Date.now() + LONGEST_START * 1000;
    while (!(await this.run(() => document.getElementById('start')?.disabled === false))) {
      if (Date.now() > end) {
        throw new Error(`The game did not start. ${this.problems.join(' ')}`);
      }
      await pause(20);
    }
    await this.run(() => tester.begin());
  }

  send(method, params) {
    return this.line.send(method, params, this.session);
  }

  /** Collects what the console of the browser says. */
  readNews({ method, params }) {
    let text = null;
    if (method === 'Runtime.consoleAPICalled') {
      text = params.args.map((part) => part.value ?? part.description ?? '').join(' ');
    } else if (method === 'Runtime.exceptionThrown') {
      text = params.exceptionDetails.exception?.description ?? params.exceptionDetails.text;
    } else if (method === 'Log.entryAdded') {
      text = `${params.entry.text} ${params.entry.url ?? ''}`;
    }
    if (text !== null && !HARMLESS.some((harmless) => text.includes(harmless))) {
      this.problems.push(text);
    }
  }

  async evaluate(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    }
    return result.value;
  }

  /** Runs a function in the page, with some values, and returns its result. */
  run(job, ...values) {
    return this.evaluate(`(${job})(...${JSON.stringify(values)})`);
  }

  /** The game goes on for so many seconds of its own time. */
  play(seconds) {
    return this.playUntil(() => false, seconds);
  }

  /** The game goes on until isDone() is true in the page, at most so many seconds of its own
      time. Tells whether it came true. */
  playUntil(isDone, seconds, ...values) {
    return this.evaluate(`tester.playUntil(
      () => (${isDone})(...${JSON.stringify(values)}), ${seconds})`);
  }

  /** Really draws this moment, so that the console also shows mistakes in drawing. It takes about
      half a second: only for moments with something special to see. */
  draw() {
    return this.run(() => tester.draw());
  }

  async key(type, code) {
    const [key, number] = KEYS[code];
    await this.send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: number });
  }

  hold(code) {
    return this.key('keyDown', code);
  }

  release(code) {
    return this.key('keyUp', code);
  }

  async press(code) {
    await this.hold(code);
    await this.release(code);
  }

  /** type: 'mousePressed', 'mouseMoved' or 'mouseReleased'. For the game each of them comes 50
      milliseconds after the last one, however slow the computer is: so a click stays a click. */
  async mouse(type, x, y) {
    this.mouseTime = type === 'mousePressed' ? Date.now() : this.mouseTime + 50;
    await this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1,
      buttons: type === 'mouseReleased' ? 0 : 1, timestamp: this.mouseTime / 1000 });
    await this.run(() => tester.settle());
  }

  /** type: 'touchStart', 'touchMove' or 'touchEnd'. fingers: all that touch the screen now, each
      one { x, y, id }. */
  async touch(type, fingers) {
    await this.send('Input.dispatchTouchEvent', { type, touchPoints: fingers });
    await this.run(() => tester.settle());
  }

  /** The middle of a button, for a click or a tap. In a small window it is scrolled into view. */
  middleOf(id) {
    return this.run((name) => {
      const button = document.getElementById(name);
      button.scrollIntoView({ block: 'center' });
      const box = button.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }, id);
  }

  async click(id) {
    const { x, y } = await this.middleOf(id);
    await this.mouse('mousePressed', x, y);
    await this.mouse('mouseReleased', x, y);
  }

  async setWindow(width, height, hasTouch) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1,
      mobile: hasTouch });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: hasTouch,
      maxTouchPoints: hasTouch ? 5 : 1 });
  }

  /** Another size of the window, with or without a touch screen. */
  async resize(width, height, hasTouch = false) {
    await this.setWindow(width, height, hasTouch);
    await this.run(() => tester.settle());
  }

  async close() {
    process.kill(-this.chrome.pid, 'SIGKILL');    // the whole group; politely takes some seconds
    await this.hasEnded;
    rmSync(this.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

/** Opens the game and begins to play. */
async function openGame(width = 480, height = 320) {
  const browser = new Browser();
  try {
    await browser.load(width, height);
  } catch (error) {
    await browser.close();
    throw error;
  }
  return browser;
}

module.exports = { openGame };
