/*
 * The three levels chosen on the start screen: in the easy game nothing costs a heart, in the
 * medium one some hits do, in the hard one every hit, and its map shows no monsters (game.js,
 * player.js, creatures.js).
 */
'use strict';

/** In the page: chooses a level with its button, with all hearts again. */
function choose(level) {
  byId('levels').querySelector(`[data-level="${level}"]`).click();
  tester.heal();
}

module.exports = async (browser, check) => {
  const pressed = await browser.run(() => levelButtons.map((button) =>
    button.getAttribute('aria-pressed')).join(' '));
  check('at the start the medium game is chosen', pressed === 'false true false', pressed);

  // One bolt of a Blitzmensch and one bite of a T-Rex
  const heartsAfterTwoHits = async (level) => {
    await browser.run(choose, level);
    return browser.run(() => {
      hitPlayer(game.time, 'lightning');
      hitPlayer(game.time, 'bite');
      return player.hearts;
    });
  };
  const easy = await heartsAfterTwoHits('easy');
  check('easy: a bolt and a bite cost nothing', easy === 5, `${easy} hearts`);
  const medium = await heartsAfterTwoHits('medium');
  check('medium: the bite costs a heart, one bolt does not yet', medium === 4, `${medium} hearts`);
  const hard = await heartsAfterTwoHits('hard');
  check('hard: each of the two costs a heart', hard === 3, `${hard} hearts`);

  // The map, with a Puschel and a horse beside her
  await browser.run(() => {
    const [puff] = tester.all('Puschel');
    const [horse] = tester.all('Pferd');
    Object.assign(puff, { x: player.x + 6, z: player.z });
    Object.assign(horse, { x: player.x - 6, z: player.z });
  });
  const dotsIn = async (level) => {
    await browser.run(choose, level);
    return browser.run(() => {
      const [puff] = tester.all('Puschel');
      const [horse] = tester.all('Pferd');
      const [boat] = tester.all('Boot');
      const dots = creatureDots();
      const monsters = dots.filter((dot) => !dot.isSword && !dot.isPlane
        && dot.color !== horse.kind.dot && dot.color !== boat.kind.dot);
      return {
        hasPuff: dots.some((dot) => dot.color === puff.kind.dot),
        hasHorse: dots.some((dot) => dot.color === horse.kind.dot),
        hasSword: dots.some((dot) => dot.isSword),
        hasPlane: dots.some((dot) => dot.isPlane),
        monsters: monsters.length,
      };
    });
  };
  const shown = await dotsIn('medium');
  check('medium: the map shows monsters, horses, swords and the airplane', shown.hasPuff
    && shown.hasHorse && shown.hasSword && shown.hasPlane, `${shown.monsters} monsters`);
  const secret = await dotsIn('hard');
  check('hard: the map shows no monster, but horses, swords and the airplane',
    secret.monsters === 0 && secret.hasHorse && secret.hasSword && secret.hasPlane,
    `${secret.monsters} monsters`);
};
