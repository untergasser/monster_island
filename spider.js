/*
 * The spiders live in the caves and in the trees of the forests, each with its web. When the
 * player comes near, a spider attacks: all of it becomes invisible but its shining eyes, it runs
 * to her and bites. Three bites within twenty seconds cost a heart (HIT_RULES in player.js).
 * When she is far again, it can be seen again and goes back to its web. Their bodies are built
 * in monsters.js.
 */
'use strict';

const SPIDER_NOTICE = 6;          // meters: who comes so near is attacked
const SPIDER_GIVES_UP = 12;       // meters: farther away it goes home again
const SPIDER_AREA = 22;           // meters: it does not go farther from its web in the tree
const SPIDER_RUN = 4;             // meters per second when it attacks
const SPIDER_BITE = 1.45;         // meters: so near it bites
const SPIDER_PAUSE = 1.2;         // seconds between two bites
const WEB_SPOKES = 8;
const WEB_RINGS = 5;

const spiderRandom = createRandom(7373);

/** All webs as thin white lines. */
function buildWebs() {
  const webs = new THREE.LineSegments(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: '#f2f2f2', transparent: true, opacity: 0.6 }));
  webs.name = 'webs';
  webs.userData.places = [];
  return webs;
}

const webs = buildWebs();

/** A round web: spokes from the middle and rings around it, standing up, turned toward
    facing. Adds its lines to places. */
function addWeb(places, x, y, z, radius, facing) {
  const sideX = Math.cos(facing);
  const sideZ = -Math.sin(facing);
  const point = (angle, distance) => [x + sideX * Math.cos(angle) * distance,
    y + Math.sin(angle) * distance, z + sideZ * Math.cos(angle) * distance];
  for (let spoke = 0; spoke < WEB_SPOKES; spoke += 1) {
    const angle = (spoke / WEB_SPOKES) * Math.PI * 2;
    places.push(...point(angle, 0), ...point(angle, radius));
    for (let ring = 1; ring <= WEB_RINGS; ring += 1) {
      const distance = (ring / WEB_RINGS) * radius;
      const next = ((spoke + 1) / WEB_SPOKES) * Math.PI * 2;
      places.push(...point(angle, distance), ...point(next, distance));
    }
  }
}

/** Trees in the forests for the spiders that live in trees, far apart. */
function findSpiderTrees(count) {
  const { spruce, leafTree } = nature.userData.places;
  const candidates = [...leafTree, ...spruce].filter((tree) => forestShare(tree.x, tree.z) > 0.5
    && tree.size[1] > 6);
  const chosen = [];
  for (let tries = 0; tries < 4000 && chosen.length < count; tries += 1) {
    const tree = candidates[Math.floor(spiderRandom() * candidates.length)];
    if (chosen.every((other) => Math.hypot(other.x - tree.x, other.z - tree.z) > 120)) {
      chosen.push(tree);
    }
  }
  return chosen;
}

let spiderTrees = null;

/** Half of the spiders live in the caves, the others in trees. Each spins its web. */
function spinWeb(creature, number) {
  const half = Math.floor(creature.kind.count / 2);
  const web = webs.userData.places;
  if (number < half) {
    const cave = WILD_CAVES[number % WILD_CAVES.length];
    const along = 14 + spiderRandom() * (cave.lengths.at(-1) - 24);
    const spot = caveSpot(cave, along);
    const side = (spiderRandom() < 0.5 ? -1 : 1) * spot.width * 0.6;
    addWeb(web, spot.x - spot.alongZ * side, spot.floor + spot.roof * 0.55,
      spot.z + spot.alongX * side, 1.3, Math.atan2(spot.alongX, spot.alongZ));
    Object.assign(creature, { cave, along, side: 0, direction: 1, home: null });
    const place = caveSpot(cave, along);
    Object.assign(creature, { x: place.x, z: place.z, y: place.floor });
  } else {
    if (spiderTrees === null) {
      spiderTrees = findSpiderTrees(creature.kind.count - half);
    }
    const tree = spiderTrees[(number - half) % spiderTrees.length];
    const angle = spiderRandom() * Math.PI * 2;
    const out = 0.06 * tree.size[0] + 1.3;
    const x = tree.x + Math.cos(angle) * out;
    const z = tree.z + Math.sin(angle) * out;
    const y = groundHeight(x, z) + 2.6;
    addWeb(web, x, y, z, 1.2, angle);
    creature.home = { x, y, z, heading: angle };
    Object.assign(creature, { x, y: y - 0.3, z, heading: angle, cave: null });
  }
  creature.spider = { state: 'waiting', nextBite: 0, victim: null };
  // The lines of all webs, anew after every spider
  webs.geometry.setAttribute('position', new THREE.Float32BufferAttribute(web, 3));
  webs.geometry.computeBoundingSphere();
}

/** Is she in reach of this spider: in its cave, or outside like the spider in its tree? */
function spiderCanReach(creature) {
  if (creature.cave !== null) {
    return player.cave !== null && player.cave.cave === creature.cave;
  }
  return player.cave === null;
}

/** Whom it attacks: a guinea pig that follows her first (guinea.js), but not in a cave, else
    she herself, if she is in its reach. null if neither is so near. */
function spiderVictim(creature, range) {
  const pet = creature.cave === null ? nearestPet(range, creature.x, creature.z) : null;
  if (pet !== null) {
    return pet;
  }
  const distance = Math.hypot(player.x - creature.x, player.z - creature.z);
  const isHer = isPlayerThere() && distance < range && spiderCanReach(creature);
  return isHer ? player : null;
}

/** Is its victim still there and in its reach? */
function canStillBite(creature, victim) {
  if (victim === player) {
    return isPlayerThere() && spiderCanReach(creature);
  }
  return victim.pet === true && victim.isHidden !== true;
}

/** It attacks: invisible but for its eyes, it runs to its victim and bites. */
function spiderAttacks(creature, seconds, time) {
  const spider = creature.spider;
  const { victim } = spider;
  creature.isInvisible = true;
  const dx = victim.x - creature.x;
  const dz = victim.z - creature.z;
  const distance = Math.hypot(dx, dz);
  const web = creature.cave === null ? creature.home : creature;
  const area = { x: web.x, z: web.z, reach: SPIDER_AREA };
  if (distance > SPIDER_GIVES_UP || !canStillBite(creature, victim)
      || !staysOnHunt(creature, victim, seconds, time, area)) {
    spider.state = 'home';
    creature.isInvisible = false;
    return;
  }
  const isFacing = turnToTarget(creature, victim, seconds, 8);
  if (distance < SPIDER_BITE) {
    creature.speed = 0;
    creature.huntTime = 0;
    if (isFacing && time >= spider.nextBite) {
      hitTarget(victim, time, 'spiderBite');
      spider.nextBite = time + SPIDER_PAUSE;
    }
    return;
  }
  const step = Math.min(distance - SPIDER_BITE * 0.8, SPIDER_RUN * seconds);
  creature.x += (dx / distance) * step;
  creature.z += (dz / distance) * step;
  stopAtPlayer(creature);
  creature.y = floorAt(creature.x, creature.y + 0.5, creature.z).height;
  creature.speed = SPIDER_RUN;
  creature.stride += step;
}

/** Back home: in the cave it walks on to and fro, in the tree it climbs up to its web. */
function spiderGoesHome(creature, seconds) {
  const { home } = creature;
  if (creature.cave !== null) {
    // Back onto the middle line of its tunnel
    const inCave = findInCave(creature.x, creature.z);
    if (inCave !== null) {
      const { cave, segment, part } = inCave;
      creature.along = lerp(cave.lengths[segment], cave.lengths[segment + 1], part);
    }
    creature.spider.state = 'waiting';
    return;
  }
  const dx = home.x - creature.x;
  const dz = home.z - creature.z;
  const distance = Math.hypot(dx, dz);
  if (distance > 0.5) {
    turnToward(creature, Math.atan2(dx, dz), seconds * 6);
    const step = Math.min(distance, creature.kind.speed * 2 * seconds);
    creature.x += (dx / distance) * step;
    creature.z += (dz / distance) * step;
    creature.y = groundHeight(creature.x, creature.z);
    creature.speed = creature.kind.speed * 2;
    creature.stride += step;
    return;
  }
  creature.y += 2 * seconds;                     // up the thread to its web
  creature.speed = creature.kind.speed;
  if (creature.y >= home.y - 0.3) {
    creature.y = home.y - 0.3;
    creature.heading = home.heading;
    creature.spider.state = 'waiting';
  }
}

/** For every update of a spider: waiting at its web or walking in its cave, attacking, or
    going home. */
function moveSpider(creature, seconds, time) {
  const spider = creature.spider;
  if (spider.state === 'attacking') {
    spiderAttacks(creature, seconds, time);
    return;
  }
  if (spider.state === 'home') {
    spiderGoesHome(creature, seconds);
    return;
  }
  const isRested = game.isRunning && time >= creature.restUntil;
  const victim = isRested ? spiderVictim(creature, SPIDER_NOTICE) : null;
  if (victim !== null) {
    spider.state = 'attacking';
    spider.victim = victim;
    return;
  }
  if (creature.cave !== null) {
    moveInCave(creature, seconds, time);
  } else {
    creature.speed = 0;
  }
}

WAYS.spider = moveSpider;
RETURNS.spider = (creature) => {
  Object.assign(creature.spider, { state: 'waiting', victim: null });
  if (creature.cave === null) {
    const { x, y, z, heading } = creature.home;
    Object.assign(creature, { x, y: y - 0.3, z, heading });
  }
};
