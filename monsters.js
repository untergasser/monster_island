/*
 * The monsters of the land, built after the children's drawings in the folder scan: soft bodies
 * of clay (clay.js) on a skeleton (figures.js), with fur, scales or skin (skin.js). Every build
 * function returns a figure that looks to +z and stands with its feet at y = 0. isNear: with its
 * fine skin or with the coarse one for far away. Moving bones are marked with moves().
 */
'use strict';


const BLUSH = '#ff8fb3';


// ----- Faces and claws -----

/** A mouth that lies on the skin. front(x, y) tells where the skin is, see Clay.front().
    middle: [x, y]. width in meters. smile: how far its corners go up, negative for an angry
    mouth. open: how high it is, as a part of its width. teeth: how much of it they cover. */
function addMouth(shapes, front, { middle, width, smile = 0.3, open = 0.3, teeth = 0.3,
  inside = '#6d1524', tongue = '#f4728c', lips = null }) {
  const [middleX, middleY] = middle;
  const upperEdge = (u) => middleY + (2 * u - 1) ** 2 * smile * width * 0.5;
  const height = (u) => open * width * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
  const white = new THREE.Color('#fffaf0');
  const pink = new THREE.Color(tongue);
  shapes.sheet(20, 10, inside, {
    at: (u, v) => {
      const x = middleX + (u - 0.5) * width;
      const y = upperEdge(u) - ((v + 1) / 2) * height(u);
      return [x, y, front(x, y) + 0.004];
    },
    thick: () => 0.004,
    paint: (u, v, color) => {
      const down = (v + 1) / 2;
      const isTooth = down < teeth && Math.abs(2 * u - 1) < 0.86;
      const away = Math.hypot((2 * u - 1) / 0.6, (down - 1) / 0.55);
      if (isTooth) {
        color.copy(white);
      } else if (away < 1) {
        color.copy(pink);
      }
    },
  });
  const rim = [];
  for (let k = 0; k <= 8; k += 1) {
    const u = k / 8;
    const x = middleX + (u - 0.5) * width * 1.06;
    rim.push([x, upperEdge(u), front(x, upperEdge(u)) + 0.004]);
  }
  shapes.tube(rim, width * 0.045, lips ?? '#4a1a1c', width * 0.045);
}

/** Changes a color a little from place to place, so that it does not look painted by a machine.
    size: of the spots in meters. */
function speckle(x, y, z, size, strength, color) {
  const at = 1 / size;
  const noise = valueNoise(x * at + z * at * 0.7 + 40, y * at - z * at * 0.5 + 40, 7);
  color.multiplyScalar(1 + (noise - 0.5) * strength);
}


// ----- Flammenwesen -----

/** A burning flame with a face, as in the drawing: two black eyes, a zigzag mouth, thin black
    arms with a small flame in each hand, thin legs with big shoes. */
function buildFlame(variant, isNear) {
  const figure = new Figure(isNear);
  const body = figure.bone('body', [0, 0.5, 0]);
  const tips = figure.chain('tip', [[0, 1.2, 0], [0, 1.6, 0], [0, 2.1, 0]], body);
  moves(body, 'pulse', 'y', 0.035, 0, 6);
  moves(tips[0], 'wave', 'z', 0.1, 0, 4.3);
  moves(tips[1], 'wave', 'z', 0.25, 1.2, 6.1);

  const feel = { pattern: [0, 0, 0, 0], repeats: 6, gloss: 0 };
  const fire = figure.clay({ cell: 0.06, melt: 0.12, material: FIRE_MATERIAL, shade: 0, feel });
  fire.tube([body, body, tips[0], tips[1]], [[0, 0.56, 0], [0, 0.78, 0], [0, 1.2, 0],
    [0.01, 1.58, 0], [-0.03, 1.95, 0]], [0.26, 0.4, 0.31, 0.15, 0.02], WHITE);
  // Tongues of fire that hug the body, on every side at another height
  const tongues = [[0.29, 0.75, 0.05, 1.22, 0.12], [-0.3, 0.9, -0.02, 1.42, 0.11],
    [0.12, 0.95, -0.27, 1.55, 0.12], [-0.16, 0.7, -0.28, 1.2, 0.13], [0.19, 1.15, 0.05, 1.72, 0.08],
    [-0.13, 1.25, -0.08, 1.8, 0.07]];
  for (const [x, y, z, top, radius] of tongues) {
    fire.tube([body, tips[0]], [[x, y, z], [x * 1.2, (y + top) / 2, z * 1.2],
      [x * 1.05, top, z * 1.05]], [radius, radius * 0.7, 0.012], WHITE, { melt: 0.06 });
  }
  const isFace = (x, y, z) => smoothstep(0.03, 0.16, z) * smoothstep(0.42, 0.3, Math.abs(x))
    * smoothstep(0.62, 0.72, y) * smoothstep(1.42, 1.28, y);
  fire.paint((x, y, z, normal, color) => {
    const high = clamp((y - 0.4) / 1.5, 0, 1);
    color.setScalar(clamp(0.95 - high * 0.75 + 0.12 * isFace(x, y, z), 0, 1));
  });
  fire.layers({ count: isNear ? 11 : 4, comb: [0, 1.1, 0],
    length: (x, y, z) => lerp(0.13, 0.012, isFace(x, y, z)) * smoothstep(2.1, 1.3, y) + 0.01 });

  // The face lies on the fire: black, with small lights in its eyes
  const face = figure.shapes(body, 'wet');
  const front = (x, y) => fire.front(x, y, 1);
  for (const side of [-1, 1]) {
    const place = [side * 0.125, 1.1, front(side * 0.125, 1.1) + 0.012];
    face.ball(0.085, BLACK, place, [0.85, 1.25, 0.5], [-0.12, side * 0.35, side * 0.1]);
    face.ball(0.02, WHITE, [place[0] - 0.02, 1.15, place[2] + 0.034], [1, 1, 0.6]);
  }
  const teeth = 7;
  for (let k = 0; k < teeth; k += 1) {
    const x = lerp(-0.2, 0.2, k / teeth);
    const nextX = lerp(-0.2, 0.2, (k + 1) / teeth);
    const y = k % 2 === 0 ? 0.92 : 0.82;
    const nextY = k % 2 === 0 ? 0.82 : 0.92;
    face.limb(0.02, [x, y, front(x, y) + 0.014], [nextX, nextY, front(nextX, nextY) + 0.014],
      BLACK);
  }

  const shoes = figure.clay({ cell: 0.034, melt: 0.04, feel: 'leather' });
  for (const side of [-1, 1]) {
    const [leg, shin, foot] = figure.leg(side, [[side * 0.13, 0.56, 0], [side * 0.15, 0.32, 0.02],
      [side * 0.15, 0.09, 0]], body, { amount: 0.85, bend: 1.2 });
    shoes.tube([leg, shin], [[side * 0.13, 0.56, 0], [side * 0.15, 0.32, 0.02],
      [side * 0.15, 0.08, 0]], [0.042, 0.038, 0.036], BLACK);
    shoes.ball(foot, [side * 0.16, 0.055, 0.07], [0.075, 0.055, 0.125], '#2b262c');
    shoes.ball(foot, [side * 0.165, 0.07, 0.14], [0.075, 0.065, 0.07], '#2b262c');
  }
  // Thin arms, with a flame in each hand. The right one throws.
  for (const side of [-1, 1]) {
    const arm = figure.limb(side < 0 ? 'leftArm' : 'rightArm', [side * 0.3, 1.0, 0.05], body);
    moves(arm, 'walk', 'y', 0.5, 0, 1, { throws: side > 0 });
    shoes.tube(arm, [[side * 0.3, 1.0, 0.05], [side * 0.55, 0.93, 0.08], [side * 0.8, 1.0, 0.12]],
      [0.03, 0.026, 0.028], BLACK);
    shoes.ball(arm, [side * 0.83, 1.01, 0.13], [0.055, 0.04, 0.055], BLACK);
    for (const finger of [-1, 0, 1]) {
      shoes.limb(arm, [side * 0.83, 1.02, 0.13], [side * (0.86 + finger * 0.04), 1.08,
        0.13 + finger * 0.045], 0.022, 0.018, BLACK, { melt: 0.02 });
    }
    const flame = figure.clay({ cell: 0.045, melt: 0.04, material: FIRE_MATERIAL, shade: 0,
      feel: { ...feel, repeats: 9 } });
    flame.tube(arm, [[side * 0.84, 1.12, 0.13], [side * 0.84, 1.2, 0.13], [side * 0.85, 1.4, 0.13]],
      [0.06, 0.075, 0.012], WHITE);
    flame.paint((x, y, z, normal, color) => {
      color.setScalar(clamp(1.1 - (y - 1.05) * 2, 0.1, 1));
    });
    flame.layers({ count: isNear ? 7 : 3, comb: [0, 1.6, 0], length: 0.06 });
  }
  return figure.finish(0.42);
}


// ----- Blattmonster -----

const BROWN = '#7a4a2a';

/** A slim green leaf with brown veins, round eyes and thin brown legs and arms. */
function buildLeaf(variant, isNear) {
  const figure = new Figure(isNear);
  const body = figure.bone('body', [0, 0.36, 0]);
  const top = figure.bone('top', [0, 0.95, 0], body);
  moves(top, 'wave', 'x', 0.05, 0, 1.3);
  const halfWidth = (u) => 0.31 * Math.sin(Math.PI * u ** 0.8) ** 0.8 * (1 - 0.25 * u);
  // The blade: bent like a shallow bowl along its middle rib, its tip leans back
  const at = (row, v) => {
    const u = row + 0.36 * row * (1 - row) * Math.abs(v);          // the rows go along the veins
    const serrated = 1 + 0.035 * Math.abs(Math.sin(u * 34)) * smoothstep(0.7, 1, Math.abs(v));
    const x = v * halfWidth(u) * serrated;
    return [x, 0.22 + 1.32 * u, 0.02 + 0.3 * x * x / 0.3 - 0.12 * (u - 0.4) ** 2 * 2
      + 0.012 * Math.sin(u * 21) * v * v];
  };
  const veins = 6;
  /** How near a place of the leaf is to a vein, from 0 to 1. */
  const veinAt = (u, v) => {
    const middle = smoothstep(0.075, 0.02, Math.abs(v) * (0.4 + halfWidth(u) * 2));
    const row = u * (veins + 1);
    const across = Math.abs(row - Math.round(row));
    const isRow = Math.round(row) >= 1 && Math.round(row) <= veins ? 1 : 0;
    return Math.max(middle, isRow * smoothstep(0.13, 0.05, across) * (1 - 0.35 * v * v));
  };
  const light = new THREE.Color('#b9e07a');
  const brown = new THREE.Color(BROWN);
  const blade = figure.bentShapes([body, top], (x, y) => (y - 0.36) / 0.59, 'skin');
  blade.sheet(64, 26, '#69b544', {
    at,
    thick: (u, v) => 0.004 + 0.022 * Math.sqrt(Math.max(0, 1 - v * v)) * Math.sin(Math.PI * u)
      + 0.008 * veinAt(u, v),
    paint: (u, v, color, isFront) => {
      color.lerp(light, 0.35 * v * v + (isFront ? 0.1 : 0.3));
      speckle(u, v * 0.3, 0, 0.07, 0.25, color);
      color.lerp(brown, 0.9 * veinAt(u, v));
    },
  });
  const wood = figure.clay({ cell: 0.02, melt: 0.025, feel: 'wood' });
  wood.tube(top, [[0, 1.45, -0.02], [0.015, 1.6, -0.05], [0.09, 1.69, -0.05], [0.16, 1.63, -0.04]],
    [0.022, 0.018, 0.015, 0.02], BROWN);

  const front = (x, y) => {
    const u = (y - 0.22) / 1.32;
    const v = clamp(x / Math.max(halfWidth(u), 0.01), -1, 1);
    return at(u, v)[2] + 0.03 * Math.sqrt(Math.max(0, 1 - v * v));
  };
  addEyes(figure, top, { middle: [0, 1.1, 0.045], apart: 0.105, size: 0.085, turn: 0.12,
    look: [-0.05, 0], iris: '#8a5a22', lid: '#7cc04f', open: 0.8, pupil: [0.85, 0.5] });
  const face = figure.shapes(top, 'wet');
  addMouth(face, front, { middle: [0, 0.965], width: 0.15, smile: 0.35, open: 0.3, teeth: 0.25 });

  for (const side of [-1, 1]) {
    const [leg, shin, foot] = figure.leg(side, [[side * 0.07, 0.4, 0], [side * 0.09, 0.22, 0.015],
      [side * 0.09, 0.05, 0]], body, { amount: 0.6, bend: 1 });
    wood.tube([leg, shin], [[side * 0.07, 0.4, 0], [side * 0.095, 0.22, 0.015],
      [side * 0.09, 0.04, 0]], [0.026, 0.022, 0.02], BROWN);
    for (const toe of [-0.5, 0, 0.5]) {
      wood.limb(foot, [side * 0.09, 0.03, 0], [side * 0.09 + Math.sin(toe) * 0.12, 0.018,
        Math.cos(toe) * 0.12], 0.02, 0.012, BROWN);
    }
    const arm = figure.limb(side < 0 ? 'leftArm' : 'rightArm', [side * 0.23, 0.9, 0.03], body);
    const forearm = figure.bone('forearm', [side * 0.38, 0.78, 0.05], arm);
    moves(arm, 'walk', 'x', 0.45, side < 0 ? Math.PI : 0);
    moves(forearm, 'wave', 'x', 0.15, side, 2.2, { rest: [-0.25, 0, 0] });
    wood.tube([arm, forearm], [[side * 0.23, 0.9, 0.03], [side * 0.38, 0.78, 0.05],
      [side * 0.5, 0.66, 0.07]], [0.022, 0.018, 0.017], BROWN);
    for (const finger of [-1, 0, 1]) {
      wood.limb(forearm, [side * 0.5, 0.66, 0.07], [side * (0.57 + 0.015 * finger),
        0.62 + finger * 0.045, 0.09], 0.014, 0.009, BROWN);
    }
  }
  return figure.finish(0.28);
}


// ----- Blitzmensch -----

/** A strong pink man with yellow blocks on his shoulders, hands and feet and a shining bolt on
    his chest. He is not so friendly. His arms can rise to shoot lightning, see lightning.js. */
function buildLightningMan(variant, isNear) {
  const figure = new Figure(isNear);
  const pink = '#ff9ade';
  const yellow = '#ffd21f';
  const body = figure.bone('body', [0, 0.95, 0]);
  const chest = figure.bone('chest', [0, 1.2, 0], body);
  const head = figure.bone('head', [0, 1.82, 0], chest);
  moves(chest, 'wave', 'x', 0.025, 0, 1.7);
  moves(head, 'walk', 'y', 0.06, 0);

  const skin = figure.clay({ cell: 0.048, melt: 0.1, feel: 'skin', shade: 0.45 });
  skin.block(body, [0, 1.0, 0], [0.24, 0.14, 0.15], 0.1, pink);
  skin.block(chest, [0, 1.42, 0], [0.34, 0.28, 0.18], 0.13, pink);
  for (const side of [-1, 1]) {
    skin.ball(chest, [side * 0.15, 1.52, 0.13], [0.15, 0.11, 0.08], pink, { melt: 0.06 });
    skin.ball(chest, [side * 0.07, 1.25, 0.13], [0.075, 0.07, 0.06], pink, { melt: 0.05 });
  }
  skin.limb(head, [0, 1.68, 0], [0, 1.82, 0.01], 0.13, 0.13, pink);
  skin.ball(head, [0, 2.01, 0.01], [0.29, 0.27, 0.27], pink);
  skin.ball(head, [0, 1.9, 0.09], [0.2, 0.12, 0.17], pink);                        // chin
  skin.ball(head, [0, 1.965, 0.29], [0.045, 0.04, 0.045], pink, { melt: 0.04 });    // nose
  for (const side of [-1, 1]) {
    skin.ball(head, [side * 0.285, 1.98, 0], [0.035, 0.065, 0.05], pink, { melt: 0.03 });
    skin.limb(head, [side * 0.045, 2.07, 0.275], [side * 0.2, 2.15, 0.2], 0.032, 0.022,
      '#b03a8c', { melt: 0.03 });                                           // angry brows
  }

  const blocks = figure.clay({ cell: 0.042, melt: 0.025, feel: 'smooth' });
  for (const side of [-1, 1]) {
    const [leg, shin, foot] = figure.leg(side, [[side * 0.15, 0.92, 0], [side * 0.17, 0.52, 0.03],
      [side * 0.18, 0.17, 0]], body, { amount: 0.5, bend: 0.9 });
    skin.tube([leg, shin], [[side * 0.14, 0.92, 0], [side * 0.17, 0.52, 0.03],
      [side * 0.18, 0.15, 0]], [0.14, 0.1, 0.09], pink);
    blocks.block(shin, [side * 0.17, 0.52, 0.09], [0.085, 0.085, 0.05], 0.035, yellow);
    blocks.block(foot, [side * 0.18, 0.09, 0.06], [0.125, 0.09, 0.185], 0.055, yellow);
    blocks.block(foot, [side * 0.18, 0.03, 0.065], [0.135, 0.03, 0.195], 0.025, '#d99a12');
    const arm = figure.limb(side < 0 ? 'leftArm' : 'rightArm', [side * 0.4, 1.62, 0], chest);
    const forearm = figure.bone('forearm', [side * 0.53, 1.26, 0], arm);
    moves(arm, 'walk', 'x', 0.45, side < 0 ? Math.PI : 0, 1, { aims: true });
    moves(forearm, 'wave', 'x', 0.05, side, 2, { rest: [-0.3, 0, 0] });
    skin.tube([arm, forearm], [[side * 0.36, 1.62, 0], [side * 0.53, 1.26, 0],
      [side * 0.57, 0.98, 0.02]], [0.12, 0.09, 0.075], pink);
    blocks.block(arm, [side * 0.43, 1.7, 0], [0.155, 0.12, 0.165], 0.06, yellow,
      { turn: [0, 0, side * -0.25] });
    blocks.block(arm, [side * 0.44, 1.585, 0], [0.165, 0.028, 0.175], 0.025, '#d99a12',
      { turn: [0, 0, side * -0.25] });
    // Heavy fists with four fingers and a thumb
    blocks.block(forearm, [side * 0.575, 0.96, 0.02], [0.1, 0.05, 0.1], 0.03, '#d99a12');
    blocks.block(forearm, [side * 0.58, 0.83, 0.03], [0.115, 0.115, 0.125], 0.05, yellow);
    for (let finger = 0; finger < 3; finger += 1) {
      const z = -0.03 + finger * 0.06;
      blocks.groove([[side * 0.7, 0.86, z], [side * 0.7, 0.75, z], [side * 0.6, 0.71, z]], 0.014,
        '#b87a10', { melt: 0.01 });
    }
    blocks.limb(forearm, [side * 0.52, 0.88, 0.15], [side * 0.58, 0.8, 0.165], 0.035, 0.03, yellow);
  }
  blocks.block(body, [0, 1.13, 0], [0.265, 0.045, 0.18], 0.03, yellow);
  blocks.block(body, [0, 1.13, 0.17], [0.06, 0.06, 0.035], 0.02, '#ff9a2a');
  // A yellow cap with jagged points, as if lightning stood on his head
  const points = figure.shapes(head, 'smooth');
  points.lathe([[0.2, 0], [0.318, 0.025], [0.325, 0.05], [0.318, 0.08], [0.3, 0.12], [0.255, 0.18],
    [0.17, 0.24], [0.08, 0.265], [0, 0.27]], yellow, [0, 2.05, -0.025], [-0.12, 0, 0],
  [0.97, 1, 0.94]);
  for (const [x, z, lean, height] of [[0, 0.04, 0, 0.26], [0.13, 0, -0.45, 0.22],
    [-0.13, 0, 0.45, 0.22], [0.05, -0.15, -0.15, 0.2], [-0.07, -0.14, 0.25, 0.18]]) {
    points.add(new THREE.ConeGeometry(0.065, height, 4), yellow,
      [x - Math.sin(lean) * 0.09, 2.29 + height * 0.3 - Math.abs(lean) * 0.09, z],
      [z * -2, 0, lean]);
  }

  const light = figure.shapes(chest, 'smooth', GLOW_MATERIAL);
  const bolt = [[-0.05, 0.17], [0.09, 0.17], [0.02, 0.035], [0.1, 0.035], [-0.06, -0.2],
    [-0.01, -0.035], [-0.09, -0.035]];
  light.flat(bolt, 0.03, '#fff27a', [0, 1.43, skin.front(0, 1.43, 1) + 0.035], [-0.05, 0, 0],
    [1.15, 1.15, 1], 0.012);
  addEyes(figure, head, { middle: [0, 2.035, 0.205], apart: 0.11, size: 0.088, turn: 0.3,
    look: [-0.12, 0], iris: '#ffa51f', lid: '#f07cc8', open: 0.5, angry: 0.35 });
  const face = figure.shapes(head, 'wet');
  addMouth(face, (x, y) => skin.front(x, y, 1), { middle: [0, 1.87], width: 0.21, smile: 0.35,
    open: 0.32, teeth: 0.6 });
  return figure.finish(0.45);
}


// ----- Puschel -----

/** Puschel: a ball of long soft fur with yellow eyes and two small teeth. It hops. */
function buildPuff(color, isNear) {
  const figure = new Figure(isNear);
  const body = figure.bone('body', [0, 0, 0]);
  moves(body, 'pulse', 'y', 0.05, 0, 3);
  const fur = figure.clay({ cell: 0.06, melt: 0.08, shade: 0, feel: isNear
    ? { pattern: [0, 0, 0, 0], repeats: 2.6, gloss: 0 } : 'coat',
  material: isNear ? FUR_MATERIAL : FIGURE_MATERIAL });
  const thick = isNear ? 0 : 0.045;
  fur.ball(body, [0, 0.26, 0], 0.235 + thick, color);
  fur.ball(body, [0, 0.45, -0.01], [0.07 + thick, 0.07 + thick, 0.07 + thick], color);
  fur.paint((x, y, z, normal, mixed) => {
    speckle(x, y, z, 0.12, 0.3, mixed);
    mixed.multiplyScalar(lerp(0.8, 1.1, clamp((y - 0.03) / 0.4, 0, 1)));
  });
  if (isNear) {
    const isFace = (x, y, z) => smoothstep(0.1, 0.2, z) * smoothstep(0.24, 0.14, Math.abs(x))
      * smoothstep(0.1, 0.17, y) * smoothstep(0.43, 0.35, y);
    fur.layers({ count: 14, comb: [0, -0.5, 0.1], length: (x, y, z) =>
      lerp(0.1, 0.02, isFace(x, y, z)) + 0.07 * smoothstep(0.38, 0.53, y) });
  }
  addEyes(figure, body, { middle: [0, 0.315, 0.2], apart: 0.095, size: 0.082, turn: 0.32,
    white: '#ffdf3a', iris: '#ff9d1c', lid: color, open: 0.95, pupil: [0.85, 0.55] });
  const face = figure.shapes(body, 'wet');
  const front = (x, y) => 0.012 + Math.sqrt(Math.max(0, 0.25 ** 2 - x * x - (y - 0.26) ** 2));
  addMouth(face, front, { middle: [0, 0.215], width: 0.12, smile: 0.4, open: 0.38, teeth: 0 });
  const teeth = figure.shapes(body, 'horn');
  for (const side of [-1, 1]) {
    teeth.spike(0.013, [side * 0.03, 0.212, front(0.03, 0.21) + 0.012],
      [side * 0.028, 0.175, front(0.03, 0.18) + 0.016], '#fffaf0', 8);
  }
  return figure.finish(0.32);
}


// ----- Antennenmonster -----

const YELLOW_DOT = new THREE.Color('#ffe14d');

/** Blue long fur with yellow dots, two antennas, big black eyes and yellow claws at its hands,
    which it can throw (see antenna.js). */
function buildAntennaMonster(variant, isNear) {
  const figure = new Figure(isNear);
  const blue = '#4f9fec';
  const body = figure.bone('body', [0, 0.45, 0]);
  const head = figure.bone('head', [0, 1.05, 0], body);
  moves(head, 'walk', 'z', 0.07, 0);
  moves(body, 'pulse', 'y', 0.015, 0, 2.4);
  const thick = isNear ? 0 : 0.03;
  const fur = figure.clay({ cell: 0.075, melt: 0.14, shade: isNear ? 0.2 : 0.5, feel: isNear
    ? { pattern: [0, 0, 0, 0], repeats: 2, gloss: 0 } : 'coat',
  material: isNear ? FUR_MATERIAL : FIGURE_MATERIAL });
  fur.tube([body, head], [[0, 0.6, 0], [0, 0.95, 0], [0, 1.32, 0.02]],
    [0.3 + thick, 0.27 + thick, 0.29 + thick], blue);
  const skin = figure.clay({ cell: 0.045, melt: 0.05, feel: 'skin' });
  for (const side of [-1, 1]) {
    const [leg, shin, foot] = figure.leg(side, [[side * 0.14, 0.5, 0], [side * 0.15, 0.28, 0.02],
      [side * 0.15, 0.1, 0]], body, { amount: 0.6, bend: 0.9 });
    skin.tube([leg, shin], [[side * 0.14, 0.5, 0], [side * 0.15, 0.28, 0.02],
      [side * 0.15, 0.1, 0]], [0.1, 0.085, 0.075], '#3d86cf');
    skin.ball(foot, [side * 0.155, 0.06, 0.07], [0.1, 0.06, 0.16], '#3d86cf');
    for (const toe of [-1, 0, 1]) {
      skin.ball(foot, [side * 0.155 + toe * 0.058, 0.05, 0.2], [0.04, 0.045, 0.045], '#3d86cf',
        { melt: 0.02 });
    }
    const arm = figure.limb(side < 0 ? 'leftArm' : 'rightArm', [side * 0.26, 1.08, 0.02], body);
    moves(arm, 'walk', 'x', 0.3, side < 0 ? Math.PI : 0, 1, { throws: true });
    fur.tube(arm, [[side * 0.24, 1.08, 0.02], [side * 0.45, 1.02, 0.06], [side * 0.64, 1.08, 0.1]],
      [0.09 + thick, 0.075 + thick, 0.065 + thick], blue);
    skin.ball(arm, [side * 0.71, 1.1, 0.11], [0.07, 0.065, 0.06], '#3d86cf');
    // The yellow claws hang on a bone of their own, so that they can be thrown and grow again
    const hand = figure.bone('claws', [side * 0.73, 1.1, 0.11], arm);
    moves(hand, 'wave', 'z', 0.03, side, 2, { isClaws: true });
    const nails = figure.shapes(hand, 'horn');
    for (let k = 0; k < 4; k += 1) {
      const angle = -0.75 + k * 0.5;
      const [out, up] = [Math.cos(angle), Math.sin(angle)];
      const base = [side * (0.73 + out * 0.045), 1.1 + up * 0.05, 0.11 + (k % 2) * 0.03];
      nails.tube([base, [base[0] + side * out * 0.13, base[1] + up * 0.13 + 0.015, base[2] + 0.02],
        [base[0] + side * out * 0.27, base[1] + up * 0.24 - 0.02, base[2] + 0.05]], 0.024,
      '#ffd92e', 0.004);
    }
    const feeler = figure.bone('feeler', [side * 0.1, 1.56, 0], head);
    const tip = figure.bone('feelerTip', [side * 0.2, 1.82, 0.02], feeler);
    moves(feeler, 'wave', 'z', 0.1, side, 2.1);
    moves(tip, 'wave', 'z', 0.22, side + 0.7, 2.1);
    const feelers = figure.bentShapes([feeler, tip], (x, y) => (y - 1.56) / 0.26, 'skin');
    feelers.tube([[side * 0.09, 1.5, 0], [side * 0.14, 1.72, 0], [side * 0.22, 1.9, 0.03],
      [side * 0.31, 2.05, 0.06]], 0.026, '#3d86cf', 0.017);
    feelers.ball(0.075, '#24427a', [side * 0.32, 2.08, 0.065]);
    feelers.ball(0.02, '#cfe6ff', [side * 0.32 - 0.03, 2.115, 0.12]);
  }
  // Yellow dots all over its fur, but not on its face
  const dots = [];
  for (let k = 0; k < 24; k += 1) {
    const angle = k * 2.4;
    const y = 0.42 + (k / 24) * 1.1;
    const isOnFace = Math.cos(angle) > 0.3 && y > 0.98;
    if (!isOnFace) {
      dots.push([Math.sin(angle) * 0.3, y, Math.cos(angle) * 0.3]);
    }
  }
  fur.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.15, 0.25, color);
    color.multiplyScalar(lerp(0.75, 1.08, clamp((y - 0.35) / 0.9, 0, 1)));
    for (const [dotX, dotY, dotZ] of dots) {
      const away = Math.hypot(x - dotX, y - dotY, z - dotZ);
      color.lerp(YELLOW_DOT, smoothstep(0.1, 0.075, away));
    }
  });
  if (isNear) {
    const isFace = (x, y, z) => smoothstep(0.08, 0.2, z) * smoothstep(0.3, 0.2, Math.abs(x))
      * smoothstep(0.95, 1.05, y) * smoothstep(1.56, 1.46, y);
    fur.layers({ count: 14, comb: [0, -0.7, 0], length: (x, y, z) =>
      lerp(0.085, 0.015, isFace(x, y, z)) + 0.08 * smoothstep(0.65, 0.4, y) });
  }
  addEyes(figure, head, { middle: [0, 1.33, 0.235], apart: 0.125, size: 0.105, turn: 0.35,
    white: '#17151c', iris: null, lid: '#4f9fec', open: 1, pupil: [0.95, 0.1] });
  const face = figure.shapes(head, 'wet');
  const front = (x, y) => 0.03 + Math.sqrt(Math.max(0, 0.29 ** 2 - x * x
    - Math.max(0, y - 1.32) ** 2));
  addMouth(face, front, { middle: [0, 1.17], width: 0.19, smile: 0.35, open: 0.32, teeth: 0.3 });
  return figure.finish(0.38);
}



// ----- Sternmonster -----

/** A red star with green and white stripes: its upper points are its arms, on top sits a round
    white head with a red sombrero. */
function buildStarMonster(variant, isNear) {
  const figure = new Figure(isNear);
  const red = '#e8282c';
  const green = '#3fa34d';
  const yellow = '#ffd92e';
  const body = figure.bone('body', [0, 0.5, 0]);
  const head = figure.bone('head', [0, 1.18, 0], body);
  moves(body, 'walk', 'z', 0.1, 0);
  moves(head, 'walk', 'z', -0.12, 0);

  const star = figure.clay({ cell: 0.032, melt: 0.09, feel: 'cloth', shade: 0.4 });
  star.ball(body, [0, 0.82, 0], [0.27, 0.27, 0.17], red);
  star.limb(body, [0, 0.9, 0], [0, 1.2, 0], 0.17, 0.08, red);
  const legs = figure.clay({ cell: 0.04, melt: 0.05, feel: 'skin' });
  for (const side of [-1, 1]) {
    const arm = figure.limb(side < 0 ? 'leftArm' : 'rightArm', [side * 0.18, 0.95, 0], body);
    const tip = figure.bone('armTip', [side * 0.4, 1.0, 0], arm);
    moves(arm, 'wave', 'z', 0.16, 0, 2.6);
    moves(tip, 'wave', 'z', 0.2, -0.8, 2.6);
    star.tube([arm, tip], [[side * 0.1, 0.93, 0], [side * 0.4, 1.0, 0], [side * 0.66, 1.05, 0]],
      [0.17, 0.1, 0.03], red);
    star.limb(body, [side * 0.1, 0.75, 0], [side * 0.27, 0.44, 0], 0.17, 0.07, red);
    const [leg, shin, foot] = figure.leg(side, [[side * 0.15, 0.5, 0], [side * 0.17, 0.28, 0.02],
      [side * 0.17, 0.08, 0]], body, { amount: 0.55, bend: 0.8 });
    legs.tube([leg, shin], [[side * 0.15, 0.52, 0], [side * 0.17, 0.28, 0.02],
      [side * 0.17, 0.08, 0]], [0.095, 0.085, 0.075], green);
    legs.ball(foot, [side * 0.18, 0.06, 0.055], [0.095, 0.06, 0.15], green);
    legs.ball(foot, [side * 0.18, 0.075, 0.14], [0.09, 0.07, 0.07], '#358f42');
  }
  const stripes = [[0.93, WHITE], [0.8, green], [0.67, WHITE]];
  star.paint((x, y, z, normal, color) => {
    for (const [middle, stripe] of stripes) {
      const away = Math.abs(y - middle - 0.05 * Math.cos(x * 9));
      const isOnBody = smoothstep(0.38, 0.3, Math.abs(x));
      color.lerp(new THREE.Color(stripe), smoothstep(0.047, 0.023, away) * isOnBody);
    }
    speckle(x, y, z, 0.1, 0.15, color);
  });

  const face = figure.clay({ cell: 0.045, melt: 0.05, feel: 'skin', shade: 0.35 });
  face.ball(head, [0, 1.37, 0], [0.25, 0.27, 0.235], '#fff6ee');
  face.ball(head, [0, 1.35, 0.235], [0.035, 0.032, 0.035], '#ffe3d6', { melt: 0.03 });
  for (const side of [-1, 1]) {
    face.stain([side * 0.16, 1.31, 0.19], [0.055, 0.04, 0.06], BLUSH, { edge: 0.03 });
  }
  const front = (x, y) => face.front(x, y, 1);
  addEyes(figure, head, { middle: [0, 1.42, 0.165], apart: 0.09, size: 0.07, turn: 0.3,
    iris: '#4a7a2c', lid: '#fff0e6', open: 0.9 });
  const marks = figure.shapes(head, 'wet');
  addMouth(marks, front, { middle: [0, 1.29], width: 0.17, smile: 0.45, open: 0.36, teeth: 0.32 });

  // The sombrero: a wide brim that bends up, a high crown, a yellow band and small balls
  const hat = figure.shapes(head, 'cloth');
  const tilt = [-0.12, 0, 0];
  const place = [0, 1.55, -0.03];
  hat.lathe([[0.12, 0.0], [0.24, -0.005], [0.36, 0.01], [0.46, 0.05], [0.52, 0.11], [0.535, 0.12],
    [0.525, 0.09], [0.47, 0.025], [0.37, -0.02], [0.24, -0.035], [0.12, -0.03]], red, place, tilt);
  hat.lathe([[0.2, -0.01], [0.195, 0.06], [0.165, 0.17], [0.12, 0.27], [0.06, 0.315], [0, 0.32]],
    red, place, tilt);
  hat.lathe([[0.2, 0.02], [0.212, 0.03], [0.206, 0.075], [0.19, 0.085]], yellow, place, tilt);
  const zigzag = 12;
  for (let k = 0; k < zigzag; k += 1) {
    const angle = (k / zigzag) * Math.PI * 2;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    hat.ball(0.032, yellow, [x * 0.53, 1.55 + 0.115 + z * 0.53 * 0.12, z * 0.53 - 0.03]);
    hat.ball(0.028, WHITE, [x * 0.38, 1.55 + 0.012 + z * 0.38 * 0.12, z * 0.38 - 0.03],
      [1, 0.4, 1]);
  }
  return figure.finish(0.42);
}


// ----- Neandertaler -----

/** A big man with a flat forehead, thick eyebrows, wild hair and a beard, in a fur dress that
    hangs on one shoulder. He holds a spear; when he has thrown it, his hand is empty (see
    caveman.js). */
function buildCaveman(variant, isNear) {
  const figure = new Figure(isNear);
  const skin = '#f0bf95';
  const hair = '#5f3a1e';
  const fur = '#d9772f';
  const body = figure.bone('body', [0, 0.95, 0]);
  const chest = figure.bone('chest', [0, 1.3, 0], body);
  const head = figure.bone('head', [0, 1.92, 0.08], chest);
  moves(chest, 'walk', 'y', 0.08, 0);
  moves(head, 'walk', 'y', -0.08, 0);

  const flesh = figure.clay({ cell: 0.05, melt: 0.09, feel: 'skin', shade: 0.5 });
  flesh.ball(chest, [0, 1.55, 0], [0.36, 0.3, 0.24], skin);
  flesh.ball(body, [0, 1.15, 0.03], [0.32, 0.28, 0.26], skin);
  flesh.limb(head, [0, 1.75, 0.03], [0, 1.95, 0.1], 0.14, 0.13, skin);
  // The head: a low skull, a strong brow, broad cheeks, a big nose
  flesh.ball(head, [0, 2.12, 0.08], [0.23, 0.22, 0.24], skin);
  flesh.ball(head, [0, 2.02, 0.17], [0.19, 0.15, 0.16], skin, { melt: 0.06 });
  flesh.limb(head, [-0.12, 2.175, 0.265], [0.12, 2.175, 0.265], 0.05, 0.05, skin, { melt: 0.05 });
  flesh.limb(head, [0, 2.13, 0.31], [0, 2.07, 0.36], 0.035, 0.06, '#e9ab82', { melt: 0.03 });
  for (const side of [-1, 1]) {
    flesh.hollow([side * 0.1, 2.12, 0.32], [0.065, 0.055, 0.06], null, { melt: 0.03 });
  }
  const arms = [];
  for (const side of [-1, 1]) {
    flesh.ball(head, [side * 0.055, 2.055, 0.33], [0.04, 0.032, 0.035], '#e9ab82', { melt: 0.02 });
    flesh.ball(head, [side * 0.235, 2.09, 0.07], [0.03, 0.06, 0.045], skin, { melt: 0.03 });
    flesh.stain([side * 0.14, 2.03, 0.28], [0.06, 0.05, 0.08], '#ee8f78', { edge: 0.05 });
    const [leg, shin, foot] = figure.leg(side, [[side * 0.17, 0.95, 0], [side * 0.2, 0.52, 0.05],
      [side * 0.21, 0.12, -0.02]], body, { amount: 0.5, bend: 0.8 });
    flesh.tube([leg, shin], [[side * 0.16, 0.95, 0], [side * 0.2, 0.52, 0.05],
      [side * 0.21, 0.3, -0.02], [side * 0.21, 0.1, -0.01]].slice(0, 3),
    [0.17, 0.115, 0.115], skin, { melt: 0.1 });
    flesh.limb(shin, [side * 0.21, 0.3, -0.02], [side * 0.21, 0.09, -0.01], 0.105, 0.075, skin,
      { melt: 0.05 });
    // Big bare feet with five toes
    flesh.limb(foot, [side * 0.21, 0.075, -0.05], [side * 0.225, 0.055, 0.17], 0.08, 0.075, skin,
      { melt: 0.05 });
    for (let toe = 0; toe < 5; toe += 1) {
      const size = toe === 0 ? 0.042 : 0.034 - toe * 0.002;
      const x = side * (0.165 + toe * 0.037);
      flesh.ball(foot, [x, 0.04, 0.27 - toe * 0.018], [size * 0.9, size, size * 1.1], skin,
        { melt: 0.012 });
    }
    const arm = figure.limb(side < 0 ? 'leftArm' : 'rightArm', [side * 0.36, 1.68, 0], chest);
    const forearm = figure.bone('forearm', [side * 0.46, 1.33, -0.02], arm);
    moves(arm, 'walk', 'x', 0.4, side < 0 ? Math.PI : 0, 1, { throws: side > 0 });
    moves(forearm, 'wave', 'x', 0.04, side, 1.7, { rest: [side > 0 ? -0.5 : -0.2, 0, 0] });
    flesh.tube([arm, forearm], [[side * 0.32, 1.68, 0], [side * 0.46, 1.33, -0.02],
      [side * 0.49, 1.03, 0.03]], [0.135, 0.095, 0.075], skin);
    // A fist: the back of the hand, four fingers around the shaft and the thumb
    flesh.ball(forearm, [side * 0.495, 0.95, 0.04], [0.06, 0.085, 0.08], skin, { melt: 0.05 });
    for (let finger = 0; finger < 4; finger += 1) {
      const y = 1.0 - finger * 0.035;
      flesh.tube(forearm, [[side * 0.51, y, 0.09], [side * 0.47, y - 0.005, 0.125],
        [side * 0.435, y - 0.01, 0.09]], [0.024, 0.022, 0.018], skin, { melt: 0.012 });
    }
    flesh.limb(forearm, [side * 0.46, 1.0, 0.05], [side * 0.445, 0.96, 0.12], 0.026, 0.022, skin,
      { melt: 0.015 });
    arms.push(forearm);
  }

  // The dress: orange fur from the left shoulder to the thighs, with a rope around the middle
  const thick = isNear ? 0 : 0.02;
  const dress = figure.clay({ cell: 0.065, melt: 0.07, shade: 0.3, bend: 0.2, feel: isNear
    ? { pattern: [0, 0, 0, 0], repeats: 2.6, gloss: 0 } : 'coat',
  material: isNear ? FUR_MATERIAL : FIGURE_MATERIAL });
  dress.ball(chest, [0, 1.48, 0.0], [0.385 + thick, 0.27, 0.265 + thick], fur);
  dress.ball(body, [0, 1.14, 0.03], [0.35 + thick, 0.3, 0.29 + thick], fur);
  dress.tube(body, [[0, 1.0, 0.02], [0, 0.8, 0.01], [0, 0.72, 0]], [0.33, 0.35, 0.33], fur);
  dress.limb(chest, [-0.2, 1.62, 0.1], [-0.25, 1.76, 0], 0.13, 0.1, fur);
  dress.limb(chest, [-0.2, 1.62, -0.1], [-0.25, 1.76, 0], 0.13, 0.1, fur);
  dress.hollow([0.42, 1.86, 0], [0.62, 0.24, 0.6], null, { melt: 0.03, turn: [0, 0, 0.5] });
  dress.hollow([0, 0.5, 0], [0.6, 0.18, 0.6], null, { melt: 0.03 });
  const spots = [[0.2, 1.2, 0.3], [-0.24, 1.38, 0.24], [0.02, 0.88, 0.36], [-0.3, 0.98, 0.18],
    [0.33, 0.95, 0.1], [0.25, 1.25, -0.24], [-0.15, 1.05, -0.3], [-0.05, 1.45, -0.26],
    [0.1, 0.85, -0.34], [-0.36, 1.2, -0.05]];
  const dark = new THREE.Color('#7a3a16');
  dress.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.16, 0.3, color);
    for (const [spotX, spotY, spotZ] of spots) {
      color.lerp(dark, 0.85 * smoothstep(0.1, 0.06, Math.hypot(x - spotX, y - spotY, z - spotZ)));
    }
  });
  if (isNear) {
    dress.layers({ count: 9, length: 0.055, comb: [0, -0.7, 0] });
  }
  const rope = figure.clay({ cell: 0.035, melt: 0.02, feel: 'hair' });
  const ring = [];
  for (let k = 0; k <= 12; k += 1) {
    const angle = (k / 12) * Math.PI * 2;
    ring.push([Math.sin(angle) * 0.385, 1.16 + 0.012 * Math.sin(angle * 3),
      0.03 + Math.cos(angle) * 0.325]);
  }
  rope.tube(body, ring, ring.map(() => 0.026), '#c9a36d');
  rope.tube(body, [[0.12, 1.16, 0.35], [0.14, 1.06, 0.385], [0.12, 0.93, 0.375]],
    [0.028, 0.022, 0.026], '#c9a36d');
  // A necklace of three teeth
  const teeth = figure.shapes(chest, 'horn');
  for (const [x, y, z] of [[-0.075, 1.665, 0.245], [0, 1.64, 0.27], [0.075, 1.665, 0.25]]) {
    teeth.spike(0.02, [x, y, z], [x * 1.05, y - 0.085, z + 0.03], '#fff3d8', 8);
  }

  // Wild hair and a beard, in strands
  const strands = figure.clay({ cell: 0.045, melt: 0.05, feel: 'hair' });
  strands.ball(head, [0, 2.18, 0.02], [0.255, 0.21, 0.25], hair);
  strands.hollow([0, 2.03, 0.27], [0.2, 0.2, 0.24], null, { melt: 0.02 });
  const locks = [[0.2, 0.05, 1.86], [0.24, -0.08, 1.84], [0.12, -0.2, 1.8], [0, -0.24, 1.78],
    [-0.12, -0.2, 1.8], [-0.24, -0.08, 1.84], [-0.2, 0.05, 1.86]];
  for (const [x, z, low] of locks) {
    strands.tube(head, [[x * 0.7, 2.28, z * 0.7], [x * 1.25, 2.1, z * 1.1],
      [x * 1.35, low, z * 1.2]], [0.075, 0.075, 0.018], hair);
  }
  for (const [x, z, turnX] of [[0.08, 0.1, 0.1], [-0.06, 0.12, -0.12], [0.02, -0.02, 0.04],
    [0.15, 0, 0.2], [-0.15, 0, -0.2]]) {
    strands.limb(head, [x, 2.32, z], [x + turnX, 2.47, z + 0.02], 0.06, 0.012, hair);
  }
  strands.tube(head, [[-0.2, 2.08, 0.13], [-0.15, 1.93, 0.24], [0, 1.87, 0.3], [0.15, 1.93, 0.24],
    [0.2, 2.08, 0.13]], [0.035, 0.06, 0.075, 0.06, 0.035], hair);
  for (const x of [-0.1, 0, 0.1]) {
    strands.limb(head, [x, 1.88, 0.27 - Math.abs(x) * 0.4], [x * 0.8, 1.74, 0.28], 0.055, 0.014,
      hair);
  }
  // One long thick eyebrow
  strands.tube(head, [[-0.18, 2.17, 0.27], [-0.09, 2.215, 0.32], [0, 2.195, 0.335],
    [0.09, 2.215, 0.32], [0.18, 2.17, 0.27]], [0.022, 0.034, 0.03, 0.034, 0.022], hair,
  { melt: 0.01 });

  addEyes(figure, head, { middle: [0, 2.125, 0.245], apart: 0.1, size: 0.07, turn: 0.28,
    iris: '#6a4a22', lid: '#e2ab80', open: 0.8 });
  const face = figure.shapes(head, 'wet');
  addMouth(face, (x, y) => flesh.front(x, y, 1), { middle: [0, 1.985], width: 0.17, smile: 0.25,
    open: 0.26, teeth: 0.45, lips: '#8a3b2a' });

  // The spear: a shaft of wood, a sharp stone, tied on with a strap
  const spear = figure.bone('spear', [0.47, 0.98, 0.085], arms[1]);
  moves(spear, 'wave', 'z', 0.02, 0, 1, { isSpear: true, rest: [0.5, 0, 0] });
  const parts = figure.shapes(spear, 'wood');
  addSpear(parts, 0.47, 0.085, 0.3, 1.0);
  return figure.finish(0.55);
}

/** A spear that stands at x, z, from the height low, with a point of stone. Used for the spear in
    his hand and for those that fly (caveman.js). */
function addSpear(shapes, x, z, low, size) {
  const long = 1.95 * size;
  shapes.feel = 'wood';
  shapes.tube([[x, low, z], [x + 0.012, low + long * 0.45, z], [x, low + long * 0.9, z]], 0.026,
    '#8a5a32', 0.021);
  shapes.feel = 'hair';
  for (let k = 0; k < 5; k += 1) {
    shapes.add(new THREE.TorusGeometry(0.027, 0.009, 6, 12), '#d8b07a',
      [x, low + long * 0.86 + k * 0.016, z], [Math.PI / 2 + 0.2, 0, 0]);
  }
  // The stone: broad in the middle, sharp at its edges, with flat places where it was struck
  shapes.feel = 'horn';
  const base = low + long * 0.87;
  shapes.sheet(8, 4, '#8f8c88', {
    at: (u, v) => [x + v * 0.055 * Math.sin(Math.PI * (0.18 + 0.82 * u)) ** 0.8,
      base + u * 0.27 * size, z],
    thick: (u, v) => 0.02 * (1 - Math.abs(v)) * Math.sin(Math.PI * (0.2 + 0.8 * u)) + 0.001,
    paint: (u, v, color) => {
      color.multiplyScalar(0.8 + 0.4 * hash(Math.floor(u * 8), Math.floor(v * 3), 5));
    },
  });
}


// ----- Fleischfressende Pflanze -----

/** The stem of the plant, from its root to its head. */
const PLANT_STEM = [[0, 0.2, 0], [0.045, 0.5, 0], [0.065, 0.8, 0], [0.04, 1.1, 0],
  [0.01, 1.4, 0.02], [0, 1.65, 0.04], [0, 1.85, 0.05]];
/** So far each bone of the stem turns forward, and at last the head, when the plant bends down to
    somebody: right in front of it, and as far away as it can reach. */
const PLANT_BENDS = [[-0.97, 0.15], [0.68, 0.39], [0.68, 0.39], [0.68, 0.39], [0.68, 0.39],
  [0.68, 0.39], [-0.86, -0.52]];

/** A thick green stem on a brown root. Its head is a flower like a tulip with two jaws: petals
    with teeth along their edges, white spots, eyes above. It bends down and swallows somebody, who
    then sticks in its stem: there it gets thick (see plant.js). */
function buildPlant(headColor, spotColor, isNear) {
  const figure = new Figure(isNear);
  const green = '#4aa33f';
  const dark = new THREE.Color('#2f7a2c');
  const root = figure.bone('ground', [0, 0, 0]);
  const stem = figure.chain('stem', PLANT_STEM, root);
  const head = figure.bone('head', PLANT_STEM.at(-1), stem.at(-1));
  [...stem, head].forEach((bone, k) => {
    moves(bone, 'wave', k < 3 ? 'z' : 'x', 0.03, k * 0.5, 1.1, { bends: PLANT_BENDS[k] });
  });
  // Bones that make the stem thick, one above the other, and the slit that her sword cuts into it
  const thick = [0.65, 0.95, 1.25, 1.55].map((y, k) => {
    const bone = figure.bone('thick', [0.055 - 0.015 * k, y, 0], stem[k + 1]);
    return moves(bone, 'swell', 'y', 1.45, 0, 1, { height: y });
  });
  const slit = moves(figure.bone('slit', [0.055, 0.82, 0.1], thick[0]), 'cut', 'y', 1);
  const lower = figure.bone('lowerJaw', [0, 1.83, 0.08], head);
  const upper = figure.bone('upperJaw', [0, 1.93, -0.02], head);
  moves(lower, 'wave', 'x', 0, 0, 1, { opens: 0.5 });
  moves(upper, 'wave', 'x', 0.42, 0, 2.2, { opens: -1.15 });

  const wood = figure.clay({ cell: 0.05, melt: 0.09, feel: 'wood' });
  wood.ball(root, [0, 0.1, 0], [0.26, 0.17, 0.26], '#8b5a2b');
  for (let k = 0; k < 7; k += 1) {
    const angle = (k / 7) * Math.PI * 2 + 0.3;
    const long = 0.5 + 0.1 * Math.sin(k * 2.4);
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    wood.tube(root, [[x * 0.12, 0.13, z * 0.12], [x * 0.3, 0.09, z * 0.3],
      [x * long, -0.03, z * long]], [0.1, 0.065, 0.02], '#7d4f25');
  }
  const plant = figure.clay({ cell: 0.045, melt: 0.08, bend: 0.03, feel: 'skin' });
  plant.tube(stem, PLANT_STEM, [0.125, 0.105, 0.097, 0.092, 0.088, 0.092, 0.1], green,
    { joint: 0.5 });
  for (const bone of thick) {
    plant.ball(bone, bone.place, [0.108, 0.33, 0.108], green, { melt: 0.03 });
  }
  plant.paint((x, y, z, normal, color) => {
    // Light and dark lines along the stem
    const angle = Math.atan2(x - 0.04 * Math.sin(y * 2.4), z);
    color.lerp(dark, 0.45 * smoothstep(0.1, 0.9, Math.sin(angle * 7)));
  });
  for (let k = 0; k < 7; k += 1) {
    const angle = k * 2.4;
    const y = 0.82 + k * 0.075;
    const middle = 0.07 - (y - 0.8) * 0.13;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    const thorn = figure.shapes(thick[y < 1.1 ? 1 : 2], 'horn');
    thorn.tube([[middle + x * 0.07, y, z * 0.07], [middle + x * 0.13, y + 0.012, z * 0.13],
      [middle + x * 0.165, y + 0.045, z * 0.165]], 0.022, '#c9d98a', 0.003);
  }
  addSlit(figure.shapes(slit, 'wet'), slit.place);
  // Large leaves at the foot, bent like a bowl
  const leaves = figure.shapes(root, 'skin');
  for (const [angle, long, lift] of [[1.3, 0.62, 0.5], [-1.2, 0.66, 0.55], [2.7, 0.5, 0.42],
    [-2.6, 0.52, 0.4], [0.1, 0.42, 0.3]]) {
    addPlantLeaf(leaves, [0, 0.18, 0], angle, long, lift, green);
  }

  // A collar of pointed petals behind the head, as on a tulip
  const petals = figure.shapes(head, 'skin');
  for (let k = 0; k < 9; k += 1) {
    addPetal(petals, [0, 1.86, 0.0], (k / 9) * Math.PI * 2, 0.5, headColor);
  }

  // The jaws: half bowls with thick lips
  const lips = `#${new THREE.Color(headColor).multiplyScalar(0.55).getHexString()}`;
  const wall = isNear ? 0.085 : 0.14;
  const makeJaw = (bone, side) => {
    const jaw = figure.clay({ cell: 0.04, melt: 0.04, feel: 'skin', shade: 0.45 });
    const y = side > 0 ? 1.9 : 1.87;
    const high = side > 0 ? 0.34 : 0.27;
    jaw.ball(bone, [0, y, 0.34], [0.37, high, 0.42], headColor);
    jaw.ball(bone, [0, y + side * 0.05, 0.06], [0.22, 0.15, 0.2], headColor, { melt: 0.1 });
    jaw.hollow([0, y, 0.36], [0.37 - wall, high - wall, 0.42 - wall], '#8a1530', { melt: 0.02 });
    jaw.hollow([0, y - side * 5, 0.4], [6, 5, 6], null, { melt: 0.01 });
    const rim = [];
    for (let k = 0; k <= 14; k += 1) {
      const angle = lerp(-2.6, 2.6, k / 14);
      rim.push([Math.sin(angle) * 0.345, y + side * 0.012, 0.34 + Math.cos(angle) * 0.395]);
    }
    jaw.tube(bone, rim, rim.map(() => 0.042), lips, { melt: 0.02 });
    return jaw;
  };
  const upperClay = makeJaw(upper, 1);
  const lowerClay = makeJaw(lower, -1);
  const spots = [[0.02, 2.24, 0.3], [-0.2, 2.17, 0.16], [0.2, 2.15, 0.12], [0.33, 2.03, 0.3],
    [-0.33, 2.03, 0.36], [0.02, 2.13, 0.67], [-0.27, 2.0, 0.6], [0.27, 2.0, 0.6],
    [0.2, 1.68, 0.3], [-0.24, 1.7, 0.42], [0.02, 1.63, 0.55], [-0.1, 1.64, 0.2]];
  const spot = new THREE.Color(spotColor);
  const paintJaw = (x, y, z, normal, color) => {
    for (const [spotX, spotY, spotZ] of spots) {
      const away = Math.hypot(x - spotX, y - spotY, z - spotZ);
      color.lerp(spot, smoothstep(0.085, 0.05, away));
    }
  };
  upperClay.paint(paintJaw);
  lowerClay.paint(paintJaw);
  const upperTeeth = figure.shapes(upper, 'horn');
  const lowerTeeth = figure.shapes(lower, 'horn');
  for (let k = 0; k < 13; k += 1) {
    const angle = lerp(-2.05, 2.05, k / 12);
    const [x, z] = [Math.sin(angle) * 0.335, 0.35 + Math.cos(angle) * 0.385];
    const long = 0.13 + 0.035 * Math.cos(angle * 3);
    upperTeeth.spike(0.034, [x, 1.915, z], [x * 0.93, 1.915 - long, 0.35 + (z - 0.35) * 0.94],
      '#fffaf0', 8);
    const between = angle + 0.17;
    const [lowX, lowZ] = [Math.sin(between) * 0.325, 0.35 + Math.cos(between) * 0.375];
    lowerTeeth.spike(0.032, [lowX, 1.845, lowZ], [lowX * 0.95, 1.845 + long * 0.85,
      0.35 + (lowZ - 0.35) * 0.95], '#fffaf0', 8);
  }
  const tongue = figure.clay({ cell: 0.045, melt: 0.04, feel: 'wet' });
  tongue.tube(lower, [[0, 1.74, 0.15], [0, 1.76, 0.4], [0.02, 1.8, 0.64], [0.03, 1.775, 0.78]],
    [0.1, 0.12, 0.1, 0.05], '#ff7396');
  addEyes(figure, upper, { middle: [0, 2.17, 0.52], apart: 0.145, size: 0.1, turn: 0.35,
    look: [-0.08, -0.12], iris: '#7ab02c', lid: headColor, open: 0.55, angry: 0.3 });
  return figure.finish(0.42);
}

/** A slit in the stem of the plant, dark red inside, with a light edge. place: its middle. */
function addSlit(shapes, [middleX, middleY, middleZ]) {
  shapes.sheet(12, 6, '#5a0f1e', {
    at: (u, v) => {
      const x = v * 0.045 * Math.sin(Math.PI * u) ** 0.7;
      return [middleX + x, middleY + (u - 0.5) * 0.46, middleZ + 0.012 - 5 * x * x];
    },
    thick: () => 0.004,
    paint: (u, v, color) => {
      color.lerp(new THREE.Color('#c4e58a'), smoothstep(0.55, 0.8, Math.abs(v)));
    },
  });
}

/** A pointed petal that stands out from place and bends back at its tip. */
function addPetal(shapes, [x, y, z], angle, long, color) {
  const [side, up] = [Math.sin(angle), Math.cos(angle)];
  shapes.sheet(12, 8, color, {
    at: (u, v) => {
      const out = 0.08 + u * long;
      const wide = v * 0.15 * Math.sin(Math.PI * (0.25 + 0.75 * u)) ** 0.75;
      const back = 0.05 - 0.3 * u * u + 0.12 * v * v * (1 - u);
      return [x + side * out + up * wide, y + up * out - side * wide, z + back];
    },
    thick: (u, v) => 0.012 * (1 - Math.abs(v) * 0.7),
    paint: (u, v, mixed) => {
      mixed.multiplyScalar(0.55 + 0.5 * u + 0.12 * Math.sin(v * 12));
    },
  });
}

/** A pointed leaf that grows from place outward, arches and hangs down at its tip. */
function addPlantLeaf(shapes, [x, y, z], angle, long, lift, color) {
  const [outX, outZ] = [Math.sin(angle), Math.cos(angle)];
  const light = new THREE.Color('#a8d96c');
  shapes.sheet(18, 8, color, {
    at: (u, v) => {
      const out = u * long;
      const wide = v * long * 0.22 * Math.sin(Math.PI * u ** 0.75) ** 0.85;
      const up = lift * Math.sin(u * 2.5) + 0.16 * Math.abs(wide) - 0.12 * u * u;
      return [x + outX * out + outZ * wide, y + up, z + outZ * out - outX * wide];
    },
    thick: (u, v) => 0.003 + 0.012 * Math.max(0, 1 - Math.abs(v) * 2.5) * (1 - u),
    paint: (u, v, mixed) => {
      const vein = Math.max(smoothstep(0.12, 0.04, Math.abs(v)),
        0.5 * smoothstep(0.75, 1, Math.sin((u * 9 - Math.abs(v) * 1.4) * Math.PI * 2 / 1.5)));
      mixed.lerp(light, 0.55 * vein);
      mixed.multiplyScalar(0.85 + 0.25 * u);
    },
  });
}


// ----- Spinne -----

/** Red, with a black cross on its back, green horns and eight long legs. Its eyes hang on a bone
    of their own and shine: when it attacks, all the rest vanishes (see spider.js). */
function buildSpider(variant, isNear) {
  const figure = new Figure(isNear);
  const red = '#d8232a';
  const body = figure.bone('body', [0, 0.42, 0]);
  moves(body, 'wave', 'y', 0, 0, 1, { vanishes: true });
  const back = figure.bone('back', [0, 0.45, 0.05], body);
  moves(back, 'wave', 'x', 0.05, 0, 2.3);
  const clay = figure.clay({ cell: 0.04, melt: 0.05, feel: 'coat', shade: 0.45 });
  clay.ball(back, [0, 0.5, -0.24], [0.32, 0.26, 0.4], red);
  clay.ball(body, [0, 0.42, 0.16], [0.2, 0.15, 0.2], red);
  clay.ball(body, [0, 0.45, 0.36], [0.21, 0.18, 0.18], red);
  for (const side of [-1, 1]) {
    // Two short feelers beside the fangs
    clay.tube(body, [[side * 0.1, 0.36, 0.48], [side * 0.13, 0.33, 0.58], [side * 0.1, 0.24, 0.63]],
      [0.045, 0.038, 0.025], '#b81c22', { melt: 0.03 });
  }
  const black = new THREE.Color('#1b1719');
  clay.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.09, 0.3, color);
    // The black cross on its back, as in the drawing
    const isAbove = smoothstep(0.35, 0.6, normal.y);
    const along = smoothstep(0.062, 0.045, Math.abs(x)) * smoothstep(-0.62, -0.58, z)
      * smoothstep(0.05, 0.01, z);
    const across = smoothstep(0.055, 0.04, Math.abs(z + 0.2))
      * smoothstep(0.215, 0.195, Math.abs(x));
    color.lerp(black, Math.max(along, across) * isAbove);
  });
  const hard = figure.shapes(body, 'horn');
  for (const side of [-1, 1]) {
    hard.tube([[side * 0.09, 0.59, 0.36], [side * 0.14, 0.71, 0.37], [side * 0.13, 0.83, 0.42]],
      0.036, '#3fae44', 0.004);
    hard.tube([[side * 0.045, 0.34, 0.52], [side * 0.05, 0.27, 0.57], [side * 0.035, 0.2, 0.56]],
      0.022, '#2a1c1e', 0.003);
  }

  const eyeBone = figure.bone('eyes', [0, 0.5, 0.4]);
  addEyes(figure, eyeBone, { middle: [0, 0.5, 0.465], apart: 0.082, size: 0.066, turn: 0.35,
    iris: '#ff8a1f', material: GLOW_MATERIAL });
  const small = figure.shapes(eyeBone, 'wet', GLOW_MATERIAL);
  for (const side of [-1, 1]) {
    small.ball(0.026, '#ff4a3a', [side * 0.045, 0.592, 0.45]);
    small.ball(0.02, '#ff4a3a', [side * 0.13, 0.585, 0.4]);
  }

  // Eight long legs, arched as in the drawing: up to a high knee, then down to the ground. The
  // front legs point forward, the back legs backward, the front ones are the longest.
  const arch = [[0, 0], [0.2, 0.25], [0.42, 0.35], [0.67, 0.2], [0.85, -0.16], [0.93, -0.44]];
  const thickness = [0.058, 0.036, 0.042, 0.026, 0.022, 0.01];
  const fans = [0.75, 0.25, -0.25, -0.7];
  const reaches = [1.1, 1, 0.95, 1.05];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k += 1) {
      const place = [side * 0.15, 0.45, 0.27 - k * 0.1];
      // Its place in the figure: the arch, turned to the side by its fan
      const turned = arch.map(([out, y]) => [place[0] + side * Math.cos(fans[k]) * out * reaches[k],
        place[1] + y, place[2] + Math.sin(fans[k]) * out * reaches[k]]);
      const leg = figure.limb('leg', place, figure.root);
      // Four legs step together, the other four in between: each foot is lifted while it
      // swings forward (see motion.steps in animateCreature()), and none slides on the ground
      moves(leg, 'walk', 'y', 0.19 / Math.cos(fans[k]), (k % 2) * Math.PI, 1,
        { vanishes: true, steps: side, lift: 0.28 });
      const parts = figure.shapes(leg, 'coat');
      parts.tube(turned, thickness, red);
      parts.tint((x, y, z, color) => {
        color.multiplyScalar(lerp(0.45, 1, smoothstep(0, 0.5, y)));
      });
      parts.ball(0.048, '#a8161c', turned[2], [1, 0.9, 1]);
      parts.ball(0.029, '#8a1218', turned[4]);
      parts.ball(0.013, '#2a1c1e', turned[5]);
    }
  }
  return figure.finish(0.62);
}
