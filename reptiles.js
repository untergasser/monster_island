/*
 * The large ones: the Bossdrache with its purple wings, the Dunkeldino, a black raptor with a
 * rolled-up tail, and the green T-Rex. They are built like the monsters in monsters.js.
 */
'use strict';

/** Teeth along a row of points, all in the same direction. down: how long they are and where
    they point, [x, y, z]. */
function addTeeth(shapes, points, down, radius, color = '#fffaf0') {
  points.forEach(([x, y, z], k) => {
    const long = 0.75 + 0.35 * hash(k, points.length, 3);
    shapes.spike(radius, [x, y, z], [x + down[0] * long, y + down[1] * long, z + down[2] * long],
      color, shapes.corners(8, 4));
  });
}


// ----- Bossdrache -----

/** A wing like that of a bat: an arm, long fingers and thin skin between them, which hangs a
    little and has a scalloped edge. fingers: their tips as [out, back], the first one is the
    front edge. at: the shoulder. */
function addDragonWing(figure, bones, side, at, colors) {
  const [wrist, fingers] = [[2.3, 0.75], [[5.3, 0.1], [4.5, -1.7], [3.1, -2.5], [1.5, -2.45]]];
  const place = (out, back, up) => [at[0] + side * out, at[1] + up, at[2] + back];
  const alongWing = (x) => ((x - at[0]) * side) / 2.3;
  const bent = figure.bentShapes(bones, alongWing, 'scales');
  bent.tube([place(0, 0, 0), place(1.2, 0.75, 0.22), place(wrist[0], wrist[1], 0.12)],
    [0.24, 0.17, 0.13], colors.bone);
  bent.feel = 'horn';
  bent.tube([place(2.3, 0.8, 0.14), place(2.45, 1.15, 0.25), place(2.4, 1.4, 0.18)], 0.09,
    '#f3ead2', 0.01);
  bent.feel = 'leather';
  const tips = [...fingers, [0, -1.9]];
  tips.forEach(([out, back], k) => {
    if (k < fingers.length) {
      const middle = [lerp(wrist[0], out, 0.5), lerp(wrist[1], back, 0.5) + 0.12];
      bent.tube([place(wrist[0], wrist[1], 0.12), place(middle[0], middle[1], 0.2),
        place(out, back, 0)], 0.085, colors.bone, 0.018);
    }
  });
  // The skin between two fingers: from the wrist (or the body) to a hanging edge
  for (let k = 0; k < tips.length - 1; k += 1) {
    const [a, b] = [tips[k], tips[k + 1]];
    const isLast = k === tips.length - 2;
    bent.sheet(14, 10, colors.skin, {
      at: (u, v) => {
        const t = (v + 1) / 2;
        const hang = Math.sin(Math.PI * t);
        const rootOut = isLast ? lerp(wrist[0], 0, t) : wrist[0];
        const rootBack = isLast ? lerp(wrist[1], 0, t) + 0.35 * hang : wrist[1];
        const edgeOut = lerp(a[0], b[0], t) - hang * 0.18 * (a[0] - b[0]);
        const edgeBack = lerp(a[1], b[1], t) + hang * 0.42;
        return place(lerp(rootOut, edgeOut, u), lerp(rootBack, edgeBack, u),
          0.12 * (1 - u) - 0.17 * hang * u);
      },
      thick: () => 0.012,
      paint: (u, v, color) => {
        color.lerp(colors.light, 0.55 * u * (1 - v * v) + 0.1);
        color.multiplyScalar(0.85 + 0.3 * valueNoise(u * 9 + k * 5, v * 6, 21));
      },
    });
  }
}

/** Bossdrache: a huge yellow dragon with a long tail and a pink zigzag along its sides, as in the
    drawing, with pink spikes, purple wings, a mouth full of teeth and an angry look. */
function buildBossDragon(variant, isNear) {
  const figure = new Figure(isNear);
  const yellow = '#ffd83a';
  const pink = new THREE.Color('#f0439c');
  const belly = '#ffe9a8';
  const brow = '#f0ab1c';
  const body = figure.bone('body', [0, 2.6, -0.4]);
  const chest = figure.bone('chest', [0, 2.8, 0.9], body);
  const neck = figure.bone('neck', [0, 3.2, 1.9], chest);
  const head = figure.bone('head', [0, 3.85, 2.9], neck);
  const jaw = figure.bone('jaw', [0, 3.75, 3.2], head);
  const tail = figure.chain('tail', [[0, 2.35, -2.1], [0, 1.85, -3.6], [0, 1.25, -5.1],
    [0.15, 0.75, -6.5], [0.5, 0.45, -7.9], [1.1, 0.35, -9.2]], body);
  tail.forEach((bone, k) => moves(bone, 'wave', 'y', 0.05 + 0.03 * k, -k * 0.7, 1.4));
  moves(chest, 'wave', 'x', 0.02, 0, 1.3);
  moves(neck, 'wave', 'x', 0.05, 0.5, 1.3);
  moves(head, 'wave', 'x', 0.05, 1.2, 1.3);
  moves(jaw, 'wave', 'x', 0.05, 0, 1.1, { bites: true, rest: [0.1, 0, 0] });

  const clay = figure.clay({ cell: 0.16, melt: 0.6, feel: { ...FEELS.scales, repeats: 0.62 },
    shade: 0.5 });
  const spine = [[0, 2.7, 0.9], [0, 2.6, -0.4], [0, 2.35, -2.1], [0, 1.85, -3.6], [0, 1.25, -5.1],
    [0.15, 0.75, -6.5], [0.5, 0.45, -7.9], [1.1, 0.33, -9.3]];
  clay.tube([body, body, ...tail], spine, [1.15, 1.2, 1.02, 0.72, 0.5, 0.34, 0.2, 0.05], yellow);
  clay.ball(chest, [0, 2.7, 1.1], [1.2, 1.15, 1.2], yellow);
  clay.ball(body, [0, 2.35, 0.2], [1.12, 1.0, 1.9], yellow);
  clay.tube([chest, neck], [[0, 2.95, 1.5], [0, 3.3, 2.1], [0, 3.95, 2.95]], [0.95, 0.72, 0.55],
    yellow, { melt: 0.5 });
  // The head: skull, a long snout with nostrils, cheeks and brows
  clay.ball(head, [0, 4.2, 3.15], [0.68, 0.6, 0.78], yellow, { melt: 0.35 });
  clay.limb(head, [0, 4.12, 3.5], [0, 3.95, 4.75], 0.52, 0.4, yellow, { melt: 0.3 });
  for (const side of [-1, 1]) {
    clay.limb(head, [side * 0.28, 4.05, 3.7], [side * 0.2, 3.93, 4.8], 0.34, 0.28, yellow,
      { melt: 0.2 });
    clay.ball(head, [side * 0.2, 4.26, 4.92], [0.16, 0.13, 0.17], yellow, { melt: 0.15 });
    clay.hollow([side * 0.23, 4.28, 5.05], [0.07, 0.055, 0.09], '#7a4a12', { melt: 0.04 });
    // Thick brows that go down toward the nose, and folds of anger between them
    clay.tube(head, [[side * 0.64, 4.72, 3.36], [side * 0.55, 4.68, 3.68],
      [side * 0.33, 4.47, 3.98], [side * 0.2, 4.36, 4.22]], [0.07, 0.13, 0.15, 0.08], brow,
    { melt: 0.09 });
    clay.groove([[side * 0.07, 4.72, 3.72], [side * 0.05, 4.56, 4.02], [side * 0.1, 4.42, 4.26]],
      0.035, '#a8660c', { melt: 0.03 });
    clay.ball(head, [side * 0.52, 4.0, 3.3], [0.28, 0.34, 0.4], yellow, { melt: 0.25 });
  }
  clay.hollow([0, 3.55, 4.3], [1.2, 0.34, 1.35], '#a3203c', { melt: 0.08 });

  // Four strong legs with toes. Front left and back right step together.
  const toes = figure.clay({ cell: 0.13, melt: 0.14, feel: { ...FEELS.scales, repeats: 0.8 } });
  for (const z of [1.15, -1.7]) {
    for (const side of [-1, 1]) {
      const isFront = z > 0;
      const knee = [side * 1.32, 1.15, z + (isFront ? -0.12 : 0.3)];
      const ankle = [side * 1.32, 0.36, z + (isFront ? 0.06 : -0.12)];
      const phase = (side < 0) === isFront ? 0 : Math.PI;
      const [leg, shin, foot] = figure.leg(side, [[side * 0.95, 2.2, z], knee, ankle],
        isFront ? chest : body, { amount: 0.34, bend: 0.5, phase });
      clay.tube([leg, shin], [[side * 0.9, 2.25, z], knee, ankle], [0.78, 0.46, 0.36], yellow,
        { melt: 0.45 });
      toes.ball(foot, [ankle[0], 0.26, ankle[2] + 0.1], [0.42, 0.26, 0.46], yellow);
      const claws = figure.shapes(foot, 'horn');
      for (const angle of [-0.55, 0, 0.55]) {
        const [aheadX, aheadZ] = [Math.sin(angle), Math.cos(angle)];
        const tip = [ankle[0] + aheadX * 0.68, 0.18, ankle[2] + 0.12 + aheadZ * 0.68];
        toes.limb(foot, [ankle[0], 0.24, ankle[2] + 0.15], tip, 0.22, 0.17, yellow);
        claws.tube([tip, [tip[0] + aheadX * 0.2, 0.2, tip[2] + aheadZ * 0.2],
          [tip[0] + aheadX * 0.36, 0.05, tip[2] + aheadZ * 0.36]], 0.12, '#fff6e0', 0.015);
      }
    }
  }
  const light = new THREE.Color(belly);
  const height = (z) => {
    // Where the middle of its side is, from the tail to the neck
    const nodes = [[-9.3, 0.33], [-6.5, 0.75], [-3.6, 1.85], [-0.4, 2.6], [1.2, 2.9], [2.95, 4]];
    let k = 0;
    while (k < nodes.length - 2 && z > nodes[k + 1][0]) {
      k += 1;
    }
    const [[fromZ, from], [toZ, to]] = [nodes[k], nodes[k + 1]];
    return lerp(from, to, clamp((z - fromZ) / (toZ - fromZ), 0, 1));
  };
  clay.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.7, 0.25, color);
    const isBelly = smoothstep(-0.35, -0.7, normal.y) * smoothstep(3.2, 2.9, z);
    color.lerp(light, isBelly);
    if (z < 2.9 && Math.abs(x) > 0.02) {
      // The pink zigzag along both sides, as in the drawing: smaller toward the tail
      const small = smoothstep(-9.5, -1, z);
      const width = lerp(0.5, 1.15, small);
      const part = Math.abs((((z + 20) / width) % 1) - 0.5) * 2;
      const middle = height(z) + (part - 0.5) * lerp(0.12, 0.85, small);
      const away = Math.abs(y - middle) * 0.6;
      const isSide = smoothstep(0.25, 0.45, Math.abs(normal.x));
      color.lerp(pink, 0.95 * isSide * smoothstep(0.13, 0.05, away * lerp(2.4, 1, small)));
    }
    const isBack = smoothstep(0.75, 0.95, normal.y) * smoothstep(3.6, 2.6, z);
    color.lerp(pink, 0.35 * isBack);
  });

  // The lower jaw is a piece of its own, so that the mouth can open
  const jawClay = figure.clay({ cell: 0.11, melt: 0.2, feel: { ...FEELS.scales, repeats: 0.8 } });
  jawClay.limb(jaw, [0, 3.66, 3.3], [0, 3.44, 4.65], 0.38, 0.27, belly);
  for (const side of [-1, 1]) {
    jawClay.limb(jaw, [side * 0.33, 3.68, 3.3], [side * 0.16, 3.46, 4.68], 0.22, 0.17, yellow);
  }
  jawClay.hollow([0, 3.9, 4.1], [0.75, 0.29, 1.15], '#a3203c', { melt: 0.06 });
  const tongue = figure.clay({ cell: 0.08, melt: 0.08, feel: 'wet' });
  tongue.tube(jaw, [[0, 3.6, 3.4], [0, 3.62, 4.0], [0, 3.6, 4.6]], [0.18, 0.17, 0.09], '#ff7aa8');

  const upperTeeth = figure.shapes(head, 'horn');
  const lowerTeeth = figure.shapes(jaw, 'horn');
  for (const side of [-1, 1]) {
    const upperRow = [];
    const lowerRow = [];
    for (let k = 0; k < 9; k += 1) {
      const t = k / 8;
      upperRow.push([side * lerp(0.55, 0.16, t ** 2), 3.86 - 0.05 * t, lerp(3.6, 5.03, t ** 0.85)]);
      lowerRow.push([side * lerp(0.42, 0.13, t ** 2), 3.64 - 0.09 * t, lerp(3.6, 4.8, t ** 0.85)]);
    }
    addTeeth(upperTeeth, upperRow, [0, -0.27, 0.02], 0.07);
    addTeeth(lowerTeeth, lowerRow, [0, 0.22, 0.02], 0.06);
  }

  // Horns, and spikes along the back from the neck to the tail
  const horns = figure.shapes(head, 'horn');
  for (const side of [-1, 1]) {
    horns.tube([[side * 0.36, 4.62, 2.85], [side * 0.55, 5.0, 2.4], [side * 0.5, 5.25, 1.85]],
      0.17, '#fff0cf', 0.02);
    horns.tube([[side * 0.62, 4.1, 2.95], [side * 0.9, 4.15, 2.6], [side * 1.0, 4.3, 2.25]], 0.1,
      '#fff0cf', 0.015);
  }
  const backBones = [neck, chest, body, body, ...tail];
  const backPlaces = [[0, 4.05, 2.35, 0.55], [0, 3.95, 1.35, 0.75], [0, 3.85, 0.2, 0.9],
    [0, 3.72, -1.0, 0.92], [0, 3.35, -2.3, 0.8], [0, 2.56, -3.7, 0.65], [0, 1.75, -5.2, 0.5],
    [0.17, 1.08, -6.6, 0.38], [0.5, 0.64, -7.9, 0.27]];
  backPlaces.forEach(([x, y, z, size], k) => {
    const spikes = figure.shapes(backBones[k], 'horn');
    addBackSpike(spikes, x, y - size * 0.18, z, size, `#${pink.getHexString()}`);
    addBackSpike(spikes, x, y - size * 0.1 - (k > 2 ? 0.12 : -0.02), z + 0.62, size * 0.72,
      `#${pink.getHexString()}`);
  });

  const colors = { skin: '#8a3fe0', light: new THREE.Color('#c58bff'), bone: '#5f2aa8' };
  for (const side of [-1, 1]) {
    const shoulder = [side * 0.75, 3.55, 1.0];
    const wing = figure.bone('wing', shoulder, chest);
    const outer = figure.bone('wingTip', [side * 3.05, 3.67, 1.75], wing);
    moves(wing, 'flap', 'z', 0.7, side < 0 ? Math.PI : 0, 2.6, { flight: true, fold: side * 0.9 });
    moves(outer, 'flap', 'z', 0.45, (side < 0 ? Math.PI : 0) - 1.1, 2.6,
      { flight: true, fold: side * 0.75 });
    addDragonWing(figure, [wing, outer], side, shoulder, colors);
  }
  addEyes(figure, head, { middle: [0, 4.4, 3.68], apart: 0.42, size: 0.25, turn: 0.75,
    look: [-0.35, -0.05], white: '#ffe14a', iris: '#ff2a10', pupil: [0.72, 0.28], lid: brow,
    open: 0.3, angry: 0.6, feel: 'scales' });
  return figure.finish(3.0);
}

/** A flat, sharp plate on the back that leans backward. */
function addBackSpike(shapes, x, y, z, size, color) {
  shapes.sheet(8, 4, color, {
    at: (u, v) => [x, y + size * u, z + size * (0.36 * v * (1 - u) ** 0.8 - 0.45 * u * u)],
    thick: (u, v) => size * 0.09 * (1 - v * v) * (1 - 0.8 * u),
    paint: (u, v, mixed) => {
      mixed.multiplyScalar(0.75 + 0.5 * u);
    },
  });
}


// ----- Dunkeldino -----

/** A black raptor with a long snout and a red mouth, strong legs with a sickle claw, hands with
    three claws and a tail that is rolled up into a spiral. It whips with it, see dino.js. */
function buildDarkDino(variant, isNear) {
  const figure = new Figure(isNear);
  const black = '#2c2a33';
  const brown = '#b5602c';
  const body = figure.bone('body', [0, 1.2, 0]);
  const neck = figure.chain('neck', [[0, 1.38, 0.5], [0, 1.72, 0.72], [0, 1.98, 0.76]], body);
  const head = figure.bone('head', [0, 1.95, 0.76], neck[1]);
  const jaw = figure.bone('jaw', [0, 1.9, 0.86], head);
  moves(body, 'walk', 'z', 0.03, 0);
  moves(neck[0], 'walk', 'x', 0.05, 0, 2);
  moves(neck[1], 'walk', 'x', -0.05, 0, 2);
  moves(head, 'wave', 'y', 0.12, 0, 0.9);
  moves(jaw, 'wave', 'x', 0.07, 0, 1.6, { rest: [0.12, 0, 0] });

  // The tail: a row of bones. The clay is straight; at rest every bone is bent more than the one
  // before, so the tail rolls up into a spiral. When it whips, the tail unrolls with force.
  // Every piece: [length, radius at its start, how far it bends up from the piece before]
  const pieces = [[0.5, 0.23, 0.03], [0.5, 0.185, 0.05], [0.45, 0.15, 0.12], [0.36, 0.125, 0.5],
    [0.31, 0.107, 0.6], [0.27, 0.092, 0.68], [0.24, 0.08, 0.76], [0.21, 0.069, 0.84],
    [0.18, 0.058, 0.92], [0.15, 0.048, 1.0], [0.13, 0.038, 1.08]];
  const points = [[0, 1.25, -0.5]];
  for (const [length] of pieces) {
    const [x, y, z] = points.at(-1);
    points.push([x, y, z - length]);
  }
  const tail = figure.chain('tail', points, body);
  tail.forEach((bone, k) => {
    if (k === 0) {
      moves(bone, 'wave', 'y', 0.12, 0, 1.6, { rest: [pieces[0][2], 0, 0] });
    } else {
      moves(bone, 'wave', 'x', 0.03, k * 0.5, 1.6, { rest: [pieces[k][2], 0, 0], curls: true });
    }
  });

  const clay = figure.clay({ cell: 0.055, melt: 0.16, feel: { ...FEELS.scales, repeats: 2.4,
    gloss: 0.12 }, shade: 0.45 });
  clay.ball(body, [0, 1.22, 0.12], [0.27, 0.32, 0.5], black);
  clay.ball(body, [0, 1.24, -0.3], [0.24, 0.27, 0.42], black);
  clay.tube([body, ...tail], [[0, 1.22, -0.1], ...points], [0.27, ...pieces.map((one) => one[1]),
    0.02], black, { melt: 0.12 });
  clay.tube([body, neck[0], neck[1]], [[0, 1.28, 0.3], [0, 1.42, 0.52], [0, 1.72, 0.7],
    [0, 1.98, 0.78]], [0.25, 0.19, 0.125, 0.115], black, { melt: 0.12 });
  clay.ball(head, [0, 2.02, 0.86], [0.13, 0.13, 0.17], black, { melt: 0.07 });
  clay.limb(head, [0, 2.0, 0.95], [0, 1.955, 1.34], 0.105, 0.06, black, { melt: 0.07 });
  for (const side of [-1, 1]) {
    clay.limb(head, [side * 0.05, 1.985, 1.0], [side * 0.03, 1.94, 1.34], 0.07, 0.045, black,
      { melt: 0.04 });
    clay.limb(head, [side * 0.09, 2.125, 0.86], [side * 0.07, 2.08, 1.04], 0.035, 0.02, black,
      { melt: 0.04 });                                                             // brows
    clay.hollow([side * 0.03, 1.985, 1.39], [0.014, 0.011, 0.016], BLACK, { melt: 0.008 });
  }
  clay.hollow([0, 1.87, 1.18], [0.3, 0.06, 0.34], '#d32638', { melt: 0.015 });
  const bright = new THREE.Color(brown);
  const deep = new THREE.Color('#15141a');
  clay.paint((x, y, z, normal, color) => {
    // An orange-brown belly and throat, and dark stripes on the back
    const isFront = smoothstep(-0.25, -0.75, normal.y - normal.z * 0.45 * smoothstep(0.3, 0.5, z));
    color.lerp(bright, 0.85 * isFront * smoothstep(-0.75, -0.3, z) * smoothstep(0.82, 0.7, z));
    const stripe = smoothstep(0.35, 0.8, Math.sin(z * 13 + Math.sin(y * 9) * 0.6));
    color.lerp(deep, 0.75 * stripe * smoothstep(-0.2, 0.4, normal.y));
  });
  for (const side of [-1, 1]) {
    // Strong legs that stand on their toes: thigh, shin, and the long foot
    const [leg, shin, foot] = figure.leg(side, [[side * 0.2, 1.18, -0.12],
      [side * 0.27, 0.78, 0.17], [side * 0.27, 0.38, -0.17]], body, { amount: 0.55, bend: 0.8 });
    clay.tube([leg, shin], [[side * 0.17, 1.18, -0.12], [side * 0.27, 0.78, 0.17],
      [side * 0.27, 0.38, -0.17]], [0.23, 0.12, 0.062], black, { melt: 0.12 });
    clay.limb(foot, [side * 0.27, 0.38, -0.17], [side * 0.27, 0.07, 0.0], 0.06, 0.055, black,
      { melt: 0.04 });
    const nails = figure.shapes(foot, 'horn');
    for (const toe of [-0.3, 0.3]) {
      const tip = [side * 0.27 + Math.sin(toe) * 0.22, 0.045, Math.cos(toe) * 0.22];
      clay.limb(foot, [side * 0.27, 0.055, 0], tip, 0.045, 0.035, black, { melt: 0.03 });
      nails.tube([tip, [tip[0], 0.055, tip[2] + 0.05], [tip[0], 0.012, tip[2] + 0.1]], 0.026,
        '#e6dcc4', 0.004);
    }
    // The sickle claw on its inner toe, held high
    clay.limb(foot, [side * 0.21, 0.09, 0.0], [side * 0.18, 0.14, 0.08], 0.036, 0.03, black,
      { melt: 0.03 });
    nails.tube([[side * 0.18, 0.15, 0.09], [side * 0.18, 0.2, 0.15], [side * 0.18, 0.13, 0.21]],
      0.03, '#e6dcc4', 0.004);

    const arm = figure.limb(side < 0 ? 'leftArm' : 'rightArm', [side * 0.2, 1.22, 0.46], body);
    const forearm = figure.bone('forearm', [side * 0.29, 1.04, 0.42], arm);
    moves(arm, 'wave', 'x', 0.08, side, 1.9);
    moves(forearm, 'wave', 'x', 0.12, side + 0.8, 1.9);
    clay.tube([arm, forearm], [[side * 0.18, 1.22, 0.46], [side * 0.29, 1.04, 0.42],
      [side * 0.26, 0.93, 0.62]], [0.085, 0.05, 0.036], black, { melt: 0.06 });
    const fingers = figure.shapes(forearm, 'horn');
    for (const finger of [-1, 0, 1]) {
      const tip = [side * 0.26 + finger * 0.045, 0.88, 0.71];
      clay.limb(forearm, [side * 0.26, 0.93, 0.62], tip, 0.028, 0.02, black, { melt: 0.015 });
      fingers.tube([tip, [tip[0], 0.87, tip[2] + 0.05], [tip[0], 0.81, tip[2] + 0.075]], 0.018,
        '#e6dcc4', 0.003);
    }
  }

  const jawClay = figure.clay({ cell: 0.04, melt: 0.05, feel: { ...FEELS.scales, repeats: 2.4,
    gloss: 0.12 } });
  jawClay.limb(jaw, [0, 1.89, 0.9], [0, 1.845, 1.32], 0.075, 0.045, black);
  jawClay.hollow([0, 1.945, 1.18], [0.16, 0.055, 0.3], '#d32638', { melt: 0.012 });
  const tongue = figure.shapes(jaw, 'wet');
  tongue.tube([[0, 1.89, 0.98], [0, 1.9, 1.15], [0, 1.885, 1.3]], [0.035, 0.038, 0.016], '#ff8a9c');
  const upperTeeth = figure.shapes(head, 'horn');
  const lowerTeeth = figure.shapes(jaw, 'horn');
  for (const side of [-1, 1]) {
    const upperRow = [];
    const lowerRow = [];
    for (let k = 0; k < 8; k += 1) {
      const t = k / 7;
      upperRow.push([side * lerp(0.095, 0.04, t), 1.925 - 0.01 * t, lerp(1.0, 1.375, t)]);
      lowerRow.push([side * lerp(0.07, 0.03, t), 1.89 - 0.025 * t, lerp(1.0, 1.34, t)]);
    }
    addTeeth(upperTeeth, upperRow, [0, -0.05, -0.006], 0.014);
    addTeeth(lowerTeeth, lowerRow, [0, 0.042, -0.006], 0.012);
  }
  // A crest of dark feathers on its head and neck
  const crest = figure.shapes(neck[1], 'hair');
  const headCrest = figure.shapes(head, 'hair');
  for (let k = 0; k < 5; k += 1) {
    const place = k < 3 ? [0, 2.12 - k * 0.012, 0.86 - k * 0.055] : [0, 1.98 - (k - 3) * 0.1,
      0.68 - (k - 3) * 0.03];
    addCrestFeather(k < 3 ? headCrest : crest, place, 0.2 - 0.02 * k, k * 0.35);
  }
  addEyes(figure, head, { middle: [0, 2.06, 0.925], apart: 0.095, size: 0.05, turn: 0.95,
    look: [-0.45, 0], white: '#ffcf33', iris: '#ff9a1f', pupil: [0.8, 0.42], lid: black, open: 0.6,
    angry: -0.3, feel: 'scales' });
  return figure.finish(0.55);
}

/** A narrow feather that stands up from place and leans back by lean. */
function addCrestFeather(shapes, [x, y, z], long, lean) {
  shapes.sheet(8, 4, '#3a3644', {
    at: (u, v) => {
      const wide = 0.025 * v * Math.sin(Math.PI * (0.15 + 0.85 * u)) ** 0.8;
      return [x + wide, y + long * u * Math.cos(lean + u * 0.6),
        z - long * u * Math.sin(lean + 0.35 + u * 0.6)];
    },
    thick: (u, v) => 0.004 * (1 - Math.abs(v)) + 0.001,
    paint: (u, v, color) => {
      color.lerp(new THREE.Color('#d8323c'), 0.8 * smoothstep(0.55, 0.9, u));
    },
  });
}


// ----- T-Rex -----

/** Green and upright as in the drawing, with a heavy tail that slopes down to the ground, a big
    head, small arms and strong legs. Its jaw opens to bite, see trex.js. */
function buildTrex(variant, isNear) {
  const figure = new Figure(isNear);
  const green = '#4fae47';
  const dark = new THREE.Color('#2c7034');
  const light = '#cfe59a';
  const inside = '#8e2434';
  const body = figure.bone('body', [0, 1.75, -0.35]);
  const neck = figure.bone('neck', [0, 2.35, 0.35], body);
  const head = figure.bone('head', [0, 2.95, 0.8], neck);
  const jaw = figure.bone('jaw', [0, 2.92, 0.95], head);
  const tail = figure.chain('tail', [[0, 1.65, -0.9], [0, 1.3, -1.75], [0, 0.85, -2.6],
    [0.05, 0.42, -3.4], [0.25, 0.1, -4.6]], body);
  moves(body, 'walk', 'z', 0.035, 0);
  moves(neck, 'walk', 'x', 0.05, 0, 2);
  moves(head, 'walk', 'x', -0.04, 0.6, 2);
  moves(jaw, 'wave', 'x', 0.05, 0, 1.5, { bites: true, rest: [0.04, 0, 0] });
  tail.forEach((bone, k) => moves(bone, 'wave', 'y', 0.05 + 0.03 * k, -k * 0.8, 1.7));

  const clay = figure.clay({ cell: 0.085, melt: 0.35, feel: 'scales' });
  clay.ball(body, [0, 1.75, -0.4], [0.6, 0.7, 0.85], green);
  clay.ball(body, [0, 2.0, 0.2], [0.52, 0.62, 0.6], green);
  clay.tube([body, ...tail], [[0, 1.75, -0.3], [0, 1.65, -0.9], [0, 1.3, -1.75], [0, 0.85, -2.6],
    [0.05, 0.42, -3.4], [0.25, 0.07, -4.7]], [0.55, 0.52, 0.4, 0.29, 0.19, 0.05], green);
  clay.tube([body, neck], [[0, 2.0, 0.2], [0, 2.4, 0.5], [0, 2.95, 0.85]], [0.5, 0.42, 0.33],
    green);
  // The head: skull, a broad snout, nostrils, brows, and sockets for the eyes
  clay.ball(head, [0, 3.14, 1.0], [0.36, 0.34, 0.42], green, { melt: 0.2 });
  clay.limb(head, [0, 3.13, 1.15], [0, 3.02, 1.85], 0.27, 0.2, green, { melt: 0.2 });
  for (const side of [-1, 1]) {
    clay.limb(head, [side * 0.12, 3.08, 1.3], [side * 0.1, 3.0, 1.86], 0.2, 0.15, green,
      { melt: 0.1 });
    clay.limb(head, [side * 0.2, 3.36, 1.05], [side * 0.17, 3.28, 1.5], 0.085, 0.05, green,
      { melt: 0.12 });
    clay.ball(head, [side * 0.09, 3.16, 1.95], [0.07, 0.05, 0.07], green, { melt: 0.08 });
    clay.hollow([side * 0.1, 3.175, 2.01], [0.03, 0.022, 0.03], '#1d3a1e', { melt: 0.02 });
    clay.hollow([side * 0.29, 3.2, 1.3], 0.12, null, { melt: 0.05 });
  }
  clay.hollow([0, 2.75, 1.55], [0.5, 0.17, 0.62], inside, { melt: 0.04 });
  for (const side of [-1, 1]) {
    const [leg, shin, foot] = figure.leg(side, [[side * 0.36, 1.65, -0.35],
      [side * 0.5, 0.98, 0.05], [side * 0.48, 0.42, -0.35]], body, { amount: 0.42, bend: 0.6 });
    clay.tube([leg, shin, foot], [[side * 0.4, 1.6, -0.35], [side * 0.5, 0.98, 0.05],
      [side * 0.48, 0.42, -0.35], [side * 0.5, 0.12, -0.05]], [0.42, 0.26, 0.15, 0.13], green,
    { melt: 0.25 });
    const claws = figure.shapes(foot, 'horn');
    for (const toe of [-0.45, 0, 0.45]) {
      const [aheadX, aheadZ] = [Math.sin(toe), Math.cos(toe)];
      clay.limb(foot, [side * 0.5, 0.11, -0.05], [side * 0.5 + aheadX * 0.42, 0.075,
        -0.05 + aheadZ * 0.42], 0.11, 0.075, green, { melt: 0.08 });
      const [x, z] = [side * 0.5 + aheadX * 0.44, -0.05 + aheadZ * 0.44];
      claws.tube([[x, 0.1, z], [x + aheadX * 0.09, 0.1, z + aheadZ * 0.09],
        [x + aheadX * 0.16, 0.03, z + aheadZ * 0.16]], 0.05, '#f3ead2', 0.006);
    }
    const arm = figure.limb(side < 0 ? 'leftArm' : 'rightArm', [side * 0.42, 2.2, 0.55], body);
    moves(arm, 'wave', 'x', 0.12, side, 2.3);
    clay.tube(arm, [[side * 0.42, 2.2, 0.5], [side * 0.52, 1.95, 0.68], [side * 0.46, 1.86, 0.95]],
      [0.14, 0.095, 0.07], green, { melt: 0.12 });
    const nails = figure.shapes(arm, 'horn');
    for (const finger of [-1, 1]) {
      const tip = [side * (0.46 + finger * 0.05), 1.77, 1.06];
      clay.limb(arm, [side * 0.46, 1.86, 0.95], tip, 0.045, 0.035, green, { melt: 0.04 });
      nails.tube([tip, [tip[0], 1.75, 1.11], [tip[0], 1.68, 1.125]], 0.03, '#f3ead2', 0.004);
    }
  }
  clay.stain([0, 1.75, 0.75], [0.42, 1.25, 0.75], light, { edge: 0.12 });
  clay.stain([0, 1.2, -0.5], [0.4, 0.35, 1.2], light, { edge: 0.12 });
  clay.paint((x, y, z, normal, color) => {
    // Dark stripes on the back that get narrower toward the belly
    const back = smoothstep(-0.1, 0.8, normal.y);
    const wave = Math.sin(z * 7 + Math.sin(x * 5 + y * 3) * 0.7);
    color.lerp(dark, back * smoothstep(0.15, 0.7, wave) * 0.75 * (z < 1.0 ? 1 : 0.35));
    speckle(x, y, z, 0.35, 0.2, color);
  });

  const jawClay = figure.clay({ cell: 0.06, melt: 0.12, feel: 'scales' });
  jawClay.limb(jaw, [0, 2.86, 1.0], [0, 2.76, 1.72], 0.2, 0.13, light);
  for (const side of [-1, 1]) {
    jawClay.limb(jaw, [side * 0.14, 2.86, 1.05], [side * 0.08, 2.77, 1.74], 0.12, 0.09, green);
  }
  jawClay.hollow([0, 2.98, 1.45], [0.4, 0.13, 0.6], inside, { melt: 0.03 });
  const upperTeeth = figure.shapes(head, 'horn');
  const lowerTeeth = figure.shapes(jaw, 'horn');
  for (const side of [-1, 1]) {
    for (let k = 0; k < 8; k += 1) {
      const t = k / 7;
      const x = side * lerp(0.27, 0.1, t * t);
      const z = lerp(1.2, 2.0, t);
      const long = 0.09 + 0.05 * Math.sin(t * Math.PI * 1.2 + 0.4);
      upperTeeth.spike(0.028, [x, 2.93, z], [x * 0.96, 2.93 - long, z - 0.015], '#fffaf0', 8);
      if (k < 7) {
        lowerTeeth.spike(0.024, [x * 0.9, 2.84 - t * 0.02, z - 0.05],
          [x * 0.88, 2.93 - t * 0.02, z - 0.06], '#fffaf0', 8);
      }
    }
  }
  const tongue = figure.clay({ cell: 0.045, melt: 0.05, feel: 'wet' });
  tongue.tube(jaw, [[0, 2.84, 1.1], [0, 2.87, 1.4], [0, 2.87, 1.7]], [0.09, 0.09, 0.06], '#ff7aa8');
  addEyes(figure, head, { middle: [0, 3.21, 1.29], apart: 0.25, size: 0.125, turn: 0.7,
    look: [-0.28, 0], iris: '#e0a020', lid: green, open: 0.55, angry: -0.25, feel: 'scales' });
  return figure.finish(1.1);
}
