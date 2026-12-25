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
11. Shots, bites and riders use fixed places on the figures (`pointOf()` in lightning.js, `MOUNTS`
    in ride.js, `PLANE_SEAT` in plane.js, `PET_SEATS` in guinea.js): adapt them when a figure
    changes its shape.
12. A monster that runs after somebody asks `staysOnHunt()` (creatures.js): it gives up after a
    while and does not leave its area. Before every attack it asks `turnToTarget()` (creatures.js):
    it only attacks whom it looks at.
13. All files share one global scope: a name that another file already uses replaces that one
    without any message. Look for it before giving a new name.

## As decided by the user

- Much larger world than animal_valley, with mountains, walkable caves and a big sea around the
  island. Since 2026-12-21: trees, plants, stones and rocks realistic and detailed; monsters
  detailed and cute, but still recognizable as the drawings.
- Since 2026-12-23 the island is larger in the north. There is a high plateau for the Neandertaler
  and future monsters, and the mountains around it are gentle enough to walk almost everywhere.
- The player controls one figure: the drawing `spieler_frau`.
- The monsters of the drawings walk through the landscape; drawings that are no monsters (horse,
  butterfly, water lily, coral, airplane, swords) are part of the world.
- Only an introduction, a life display (hearts) and a map of the island on the screen. Since
  2026-12-22 also a pause (P or Esc, on touch screens a button) and a help page with the
  controls (H); the game stands still during both.
- Keyboard and mouse, touch, and since 2026-12-23 game controllers (gamepad.js). Whatever she can
  do needs all three, and is explained in the introduction, on the help page and in README.md.
  With a controller the cross steers the airplane like a real stick, forward down and back up, and
  buttons make it faster and slower. It flies on while one looks around. On a small controller R
  and the cross turn the view while she goes straight on; let go, or with L, the camera swings
  behind her.
- Since 2026-12-22: the island is four times as large in area, with a snowy mountain range, two
  lakes joined by a river with a waterfall that flows into the sea, a desert and a jungle.
- The volcano erupts from time to time and throws lumps onto its slopes, which disappear again.
  Meanwhile the lava rises in the crater up to the rim, but it never flows into the tunnel. Lava
  costs a heart at once, and one more every ten seconds.
- In water she can dive (dive.js), steered like the airplane.
- In the desert there are sandstorms, on the snowy mountains snowstorms (storms.js): one minute
  long, and one sees hardly anything.
- In the desert stands a pyramid (pyramid.js). In its tomb lives the Mumie (mummy.js), nobody else,
  and it never comes out.
- No monster looks sad: rather angry or friendly.
- Trees, cacti, stones and rocks cannot be walked through: she bounces off and walks on beside
  them in the same direction. Stones are as solid as one sees them, she can stand on them.
- One can look in all directions, independently of the direction in which she walks.
- At the start is a meadow. The pens in which every kind of creature was shown are gone since
  2026-12-23, they were only for working on the figures.
- Day and night, rain and thunderstorms (weather.js). Since 2026-12-22 the monsters get their
  specialities one by one, as the user describes them: each in its own file (flames.js,
  leaves.js, lightning.js, dragon.js, dino.js, trex.js, caveman.js, antenna.js, puschel.js,
  plant.js, bats.js, spider.js, guinea.js, pterosaur.js, tinti.js, mummy.js), what a hit costs in
  `HIT_RULES` (player.js).
- The carnivorous plant bends down, swallows her and holds her in its stem. Five strokes of her
  sword free her. The plant survives that, but it eats again only after 30 seconds.
- Since 2026-12-23 monsters can be defeated (fight.js): most bear 3 blows, T-Rex and Dunkeldino 6,
  the Bossdrache 12. They fall over, sink into the ground after some seconds and are back at their
  home after two minutes. Killed animals give meat, dandelions can be cut with the sword.
- Without hearts she wakes up at the start with five hearts, but without everything she had.
- Nobody walks through a monster. Monsters follow her only for a while and within their area.
- She takes a sword by walking into it. Swords are at places that one finds, the map shows them
  (swords.js). Meat that she has thrown she can pick up again.
- Since 2026-12-25 there are only a few swords (six and the one in the glass case), and in the hard
  game none near the start.
- She can ride horses at any time and a T-Rex when it is tame (ride.js).
- Boats lie at the lakes and the sea (boats.js). The Sepia has no boat, it attacks boats that come
  too near. Tinti comes to her in the sea and squirts ink into her face: the screen is black for
  three seconds, then Tinti is far away.
- The airplane (plane.js, runway.js) starts and lands on a runway and flies like a real one. Nobody
  notices or attacks it. After a crash she stands or swims where it came down and keeps everything,
  and the airplane is on its runway again. Her guinea pigs fly with her and survive a crash too.
- The Flugsaurier, two in each nest, have wings like the real ones and carry guinea pigs to their
  nests on the peaks. The airplane can fire, but its shots hit only them: then they drop the guinea
  pig, which survives, flee to their nest and try again from there. A guinea pig that was brought to
  a nest vanishes there and crawls out of the ground where it lived at first.
- At most seven guinea pigs follow her. They run behind her as a group and never overlap.
- Since 2026-12-25 they follow her into the caves too, and the monsters there attack them first.
- Since 2026-12-25 a Flugsaurier lands to catch a guinea pig and takes off again with it.
- The Antennenmonster throws its claws like small daggers. The Puschel has no feet. No stone and
  no tree hangs in the air.
- Since 2026-12-25 one chooses at the start: easy (nothing hurts), medium or hard (every hit costs
  a heart, and the map shows no monsters, only things and horses).
- The help (H, also on the start screen) shows every control of every device at once.
- Her guinea pigs attack only after she has attacked.
- The leaf monsters live on a few very tall trees and attack who comes near one.
- After the Dunkeldino's whip she faces it, flies back first and never ends up in a wall.
- Storms are rare, weather does not follow day and night, the night is short (80 s). No rain in
  the desert, more in the jungle, snow where the island is snowy.
- In an eruption lava also runs down the flanks, then cools and sinks into the ground.
- Flugsaurier also hunt up to the start meadow, and their attacks are spread over the island.
- All sounds are made in the browser (sounds.js, voices.js): no recordings, nothing that somebody
  has rights to. One hears where one is, and it must not get on anyone's nerves.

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

The tests neither see how it looks nor hear it. Therefore also in the browser, by double-click
and via a local web server: introduction, walking, running, jumping, swimming in the sea, a lake
and the river, bumping into a tree and a rock, looking around while walking, a cave, the high
plateau, striking with the sword, riding a horse, rowing a boat, starting, flying a curve, firing
and landing with the airplane, an eruption (`volcano.userData.nextEruption = 0`), the map (click
and M), pause and help (P, Esc, H), the sound and T, touch with its pause button, a wide, a tall
and a narrow window, rain, a thunderstorm and the night (`setWeather('storm')`,
`setDayTime('night')`). The console must stay empty. In the console, `player`, `view`,
`creatures`, `volcano`, `weather` and `game` can be changed.
