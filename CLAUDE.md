# Die Monsterinsel: a 3D game for children

An island with snowy mountains, a volcano, a desert, a jungle, lakes with a river, walkable caves
and a wide sea. The player walks, runs, jumps and swims; monsters and animals built after
children's drawings (`scan/`) walk, fly and swim around. Runs in the browser; the only library
is Three.js (`three.js`, copied from animal_valley).

## Fixed rules

1. Three.js is the only dependency, `three.js` is never edited. The tools need Node.js and Chrome,
   but no packages.
2. The page has to work on double-click (`file://`): ordinary scripts, no modules.
3. Load nothing from other servers, no cookies, no local storage.
4. English in the code, German in everything the children read.
5. The drawings in `scan/` may be in the repository, but upload them nowhere else.
6. iPads must stay fluid: at most about 1.1 million triangles and 160 draw calls in the widest
   views, see `node tools/measure.js`. Far creatures and small far things are not drawn.
7. After a change of the island or the caves: `node tools/caves.js` must say ok for every cave.
8. Code for beginners: meaningful names, short comments in simple English, 2 spaces, at most 100
   characters per line, braces around every if and else.
9. Figures (figures.js) are built from clay (clay.js) and hard shapes (shapes.js), once fine and
   once coarse: `build(variant, isNear)` must make the same bones both times. Copy them only with
   `cloneFigure()`, never with `clone()`, or all copies share their bones.
10. Monsters choose whom to attack with `findEnemy()` or `playerOrPet()` (shots.js) and hit with
    `hitTarget()` (guinea.js): the guinea pigs that follow the player are attacked first.
    Whoever looks for the player asks `isPlayerThere()` (fight.js) before: nobody notices her in
    the airplane or while she sleeps.
11. Shots, bites and the rider use fixed places on the figures (`pointOf()` in lightning.js,
    `SEAT_HEIGHT` in trex.js, `PLANE_SEAT` in plane.js): adapt them when a figure changes its shape.
12. A monster that runs after somebody asks `staysOnHunt()` (creatures.js): it gives up after a
    while and does not leave its area.

## As decided by the user

- Much larger world than animal_valley, with mountains, walkable caves and a big sea around the
  island. Since 2026-12-21: trees, plants, stones and rocks realistic and detailed; monsters
  detailed and cute, but still recognizable as the drawings.
- The player controls one figure: the drawing `spieler_frau`.
- The monsters of the drawings walk through the landscape; drawings that are no monsters (horse,
  butterfly, water lily, coral, airplane, swords) are part of the world.
- Only an introduction, a life display (hearts) and a map of the island on the screen. Since
  2026-12-22 also a pause (P or Esc, on touch screens a button) and a help page with the
  controls (H); the game stands still during both.
- Keyboard and mouse, touch, and since 2026-12-23 game controllers (gamepad.js). Whatever she can
  do needs all three, and is explained in the introduction, on the help page and in README.md.
- Since 2026-12-22: the island is four times as large in area, with a snowy mountain range, two
  lakes joined by a river with a waterfall that flows into the sea, a desert and a jungle.
- The volcano erupts from time to time and throws lumps onto its slopes, which disappear again.
- Trees, cacti, stones, rocks and fences cannot be walked through: she bounces off and walks on
  beside them in the same direction.
- One can look in all directions, independently of the direction in which she walks.
- At the start a field with pens: every kind of creature walks to and fro in its own pen, with a
  numbered sign. The creatures are discussed there one by one, so their numbers must not change:
  the sign of the airplane, number 17, stands beside the start.
- Day and night, rain and thunderstorms (weather.js). Since 2026-12-22 the monsters get their
  specialities one by one, as the user describes them: each in its own file (flames.js,
  leaves.js, lightning.js, dragon.js, dino.js, trex.js, caveman.js, antenna.js, puschel.js,
  plant.js, bats.js, spider.js, guinea.js), what a hit costs in `HIT_RULES` (player.js).
- Since 2026-12-23 monsters can be defeated (fight.js): most bear 3 blows, T-Rex and Dunkeldino 6,
  the Bossdrache 12. They fall over, sink into the ground after some seconds and are back at their
  home after two minutes. Killed animals give meat, dandelions can be cut with the sword.
- Without hearts she wakes up at the start with five hearts, but without everything she had.
- Nobody walks through a monster. Monsters follow her only for a while and within their area.
- Boats lie at the lakes and the sea (boats.js). The Sepia has no boat, it attacks boats that come
  too near.
- The airplane (plane.js, runway.js) starts and lands on a runway and flies like a real one. It is
  only there to look around: nobody notices or attacks it. After a crash she stands or swims where
  it came down and keeps everything, and the airplane is on its runway again.
- The Antennenmonster throws its claws like small daggers. The Puschel has no feet. No stone and
  no tree hangs in the air.

## Checks after every change

```bash
for f in $(ls *.js | grep -v '^three.js$') tools/*.js tools/tests/*.js; do node --check "$f"; done
LC_ALL=C awk 'length($0) > 100 || /\t/ {print FILENAME": "FNR}' *.html *.css tools/*.js \
  tools/tests/*.js $(ls *.js | grep -v '^three.js$')
node tools/caves.js
# These start browsers: only with a limit of memory, or the computer can get stuck
LIMIT='systemd-run --user --scope -q -p MemoryMax=3G -p MemorySwapMax=0 --'
$LIMIT node tools/test.js     # plays the game: controls, monsters, fights, boats, airplane
$LIMIT node tools/measure.js  # after changes of the island, plants or figures
```

The tests do not see how it looks. Therefore also in the browser, by double-click and via a local
web server: introduction, walking, running, jumping, swimming in the sea, a lake and the river,
bumping into a tree, looking around while walking, a cave, the field with the pens, striking with
the sword, rowing a boat, starting, flying a curve and landing with the airplane, an eruption
(`volcano.userData.nextEruption = 0`), the map (click and M), pause and help (P, Esc, H), touch
with its pause button, a wide, a tall and a narrow window, rain, a thunderstorm and the night
(`setWeather('storm')`, `setDayTime('night')`). The console must stay empty. In the console,
`player`, `view`, `creatures`, `showcase`, `volcano`, `weather` and `game` can be changed.
