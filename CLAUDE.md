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
11. Shots, bites and the rider use fixed places on the figures (`pointOf()` in lightning.js,
    `SEAT_HEIGHT` in trex.js): adapt them when a figure changes its shape.

## As decided by the user

- Much larger world than animal_valley, with mountains, walkable caves and a big sea around the
  island. Since 2026-12-21: trees, plants, stones and rocks realistic and detailed; monsters
  detailed and cute, but still recognizable as the drawings.
- The player controls one figure: the drawing `spieler_frau`.
- The monsters of the drawings walk through the landscape; drawings that are no monsters (horse,
  butterfly, water lily, coral, plane creatures, swords) are part of the world.
- Only an introduction, a life display (hearts) and a map of the island on the screen. Since
  2026-12-22 also a pause (P or Esc, on touch screens a button) and a help page with the
  controls (H); the game stands still during both.
- Keyboard and mouse, and touch.
- Since 2026-12-22: the island is four times as large in area, with a snowy mountain range, two
  lakes joined by a river with a waterfall that flows into the sea, a desert and a jungle.
- The volcano erupts from time to time and throws lumps onto its slopes, which disappear again.
- Trees, cacti, stones, rocks and fences cannot be walked through: she bounces off and walks on
  beside them in the same direction.
- One can look in all directions, independently of the direction in which she walks.
- At the start a field with pens: every kind of creature walks to and fro in its own pen, with a
  numbered sign. The creatures are discussed there one by one.
- Day and night, rain and thunderstorms (weather.js). Since 2026-12-22 the monsters get their
  specialities one by one, as the user describes them: each in its own file (flames.js,
  leaves.js, lightning.js, dragon.js, dino.js, trex.js, caveman.js, antenna.js, puschel.js,
  plant.js, bats.js, spider.js, guinea.js), what a hit costs in `HIT_RULES` (player.js).
- A sword defends: this comes later, the user will say when.

## Checks after every change

```bash
for f in $(ls *.js | grep -v '^three.js$') tools/*.js tools/tests/*.js; do node --check "$f"; done
LC_ALL=C awk 'length($0) > 100 || /\t/ {print FILENAME": "FNR}' *.html *.css tools/*.js \
  tools/tests/*.js $(ls *.js | grep -v '^three.js$')
node tools/caves.js
node tools/test.js            # plays the game: controls, pause and monsters
node tools/measure.js         # after changes of the island, plants or figures
```

The tests do not see how it looks. Therefore also in the browser, by double-click and via a local
web server: introduction, walking, running, jumping, swimming in the sea, a lake and the river,
bumping into a tree, looking around while walking, a cave, the field with the pens, an eruption
(`volcano.userData.nextEruption = 0`), the map (click and M), pause and help (P, Esc, H), touch
with its pause button, a wide, a tall and a narrow window, rain, a thunderstorm and the night
(`setWeather('storm')`, `setDayTime('night')`). The console must stay empty. In the console,
`player`, `view`, `creatures`, `showcase`, `volcano`, `weather` and `game` can be changed.
