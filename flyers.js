/*
 * What flies: bats, the Flugsaurier, the Rumpelvogel and butterflies. They are built like the
 * monsters in monsters.js, but their middle is at y = 0. Every wing has two bones: the outer
 * half beats a little later than the inner one, as with real birds.
 */
'use strict';

/** The two bones of a wing that beats up and down. at: the shoulder, joint: where it bends. fold:
    how far the wing is folded up while it does not fly, or null if it always flies. isOpen: this
    wing is only seen in the air, at rest there is another one, see addFoldedWing(). */
function addWingBones(figure, body, side, at, joint, { amount, speed, outer = 0.6, fold = null,
  isOpen = false }) {
  const wing = figure.bone(side < 0 ? 'leftWing' : 'rightWing', at, body);
  const tip = figure.bone('wingTip', joint, wing);
  const phase = side < 0 ? Math.PI : 0;
  const marks = (share) => (fold === null ? {} : { flight: true, fold: side * fold * share });
  moves(wing, 'flap', 'z', amount, phase, speed, isOpen ? { ...marks(1), isOpen } : marks(1));
  moves(tip, 'flap', 'z', amount * outer, phase - 1, speed, marks(0.8));
  return [wing, tip];
}


// ----- Fledermaus -----

/** Black, with large pointed wings, big ears, red eyes and two yellow teeth. */
function buildBat(variant, isNear) {
  const figure = new Figure(isNear);
  const black = '#322d3a';
  const grey = '#6a6274';
  const body = figure.bone('body', [0, 0, 0]);
  const head = figure.bone('head', [0, 0.08, 0.07], body);
  moves(head, 'wave', 'x', 0.1, 0, 2.7);
  const clay = figure.clay({ cell: 0.024, melt: 0.035, feel: { ...FEELS.coat, repeats: 9 },
    shade: 0.4 });
  clay.ball(body, [0, 0, 0], [0.115, 0.125, 0.14], black);
  clay.ball(body, [0, -0.015, 0.055], [0.085, 0.1, 0.09], grey);
  clay.ball(head, [0, 0.115, 0.115], [0.11, 0.105, 0.105], black);
  clay.ball(head, [0, 0.085, 0.205], [0.042, 0.032, 0.032], grey);
  for (const side of [-1, 1]) {
    clay.ball(head, [side * 0.045, 0.072, 0.19], [0.038, 0.03, 0.03], grey, { melt: 0.02 });
    clay.limb(body, [side * 0.045, -0.1, 0.03], [side * 0.05, -0.155, 0.045], 0.024, 0.018, black);
  }
  const ears = figure.shapes(head, 'skin');
  const hard = figure.shapes(head, 'horn');
  const feet = figure.shapes(body, 'horn');
  for (const side of [-1, 1]) {
    // Ears like small bowls, pink inside
    ears.sheet(9, 6, black, {
      at: (u, v) => {
        const wide = 0.052 * v * Math.sin(Math.PI * (0.22 + 0.78 * u)) ** 0.7;
        return [side * (0.066 + 0.05 * u) + wide, 0.175 + 0.155 * u,
          0.105 + 0.55 * wide * wide / 0.052 - 0.02 * u];
      },
      thick: () => 0.004,
      paint: (u, v, color, isFront) => {
        if (isFront) {
          color.lerp(new THREE.Color('#e58aa8'), 0.85 * smoothstep(1, 0.7, Math.abs(v)));
        }
      },
    });
    hard.spike(0.011, [side * 0.02, 0.062, 0.222], [side * 0.019, 0.02, 0.226], '#ffe14d', 8);
    for (const toe of [-1, 0, 1]) {
      feet.spike(0.006, [side * 0.05 + toe * 0.012, -0.16, 0.05],
        [side * 0.05 + toe * 0.016, -0.185, 0.066], '#d8d0c0', 5);
    }
  }
  hard.feel = 'wet';
  hard.ball(0.014, '#2a1c24', [0, 0.098, 0.236], [1.3, 0.8, 0.8]);
  addEyes(figure, head, { middle: [0, 0.135, 0.185], apart: 0.045, size: 0.037, turn: 0.35,
    iris: '#e02020', pupil: [0.9, 0.45], lid: black, open: 0.85, feel: 'coat' });

  for (const side of [-1, 1]) {
    const bones = addWingBones(figure, body, side, [side * 0.08, 0.03, 0.01],
      [side * 0.27, 0.05, 0.04], { amount: 0.75, speed: 14 });
    // The fingers of the wing: their tips as [out, back], the skin between them is scalloped
    const place = (out, z, up = 0) => [side * out, 0.03 + up, z];
    const wrist = [0.27, 0.1];
    const fingers = [[0.53, 0.13], [0.46, -0.05], [0.33, -0.12], [0.2, -0.14], [0.08, -0.09]];
    const alongWing = (x) => (x * side - 0.08) / 0.19;
    const skin = figure.bentShapes(bones, alongWing, 'leather');
    skin.tube([place(0.08, 0.02), place(0.18, 0.085, 0.03), place(...wrist, 0.02)], 0.014, black,
      0.01);
    for (let k = 0; k < fingers.length; k += 1) {
      const [out, z] = fingers[k];
      const isInner = k === fingers.length - 1;
      if (!isInner) {
        skin.tube([place(...wrist, 0.02), place(lerp(wrist[0], out, 0.55), lerp(wrist[1], z, 0.5)
          + 0.012, 0.02), place(out, z, -0.005)], 0.0075, grey, 0.003);
        const [nextOut, nextZ] = fingers[k + 1];
        const isLast = k === fingers.length - 2;
        skin.sheet(9, 7, '#2b2632', {
          at: (u, v) => {
            const t = (v + 1) / 2;
            const hang = Math.sin(Math.PI * t);
            const rootOut = isLast ? lerp(wrist[0], 0.08, t) : wrist[0];
            const rootZ = isLast ? lerp(wrist[1], 0.03, t) + 0.03 * hang : wrist[1];
            return place(lerp(rootOut, lerp(out, nextOut, t), u),
              lerp(rootZ, lerp(z, nextZ, t) + 0.05 * hang, u), 0.018 * (1 - u) - 0.012 * hang * u);
          },
          thick: () => 0.002,
          paint: (u, v, color) => {
            color.lerp(new THREE.Color('#5a4a68'), 0.45 * u * (1 - v * v));
          },
        });
      }
    }
    skin.feel = 'horn';
    skin.spike(0.007, place(...wrist, 0.022), place(wrist[0] + 0.012, wrist[1] + 0.045, 0.035),
      '#d8d0c0', 6);
  }
  return figure.finish(0.25);
}


// ----- Flugsaurier -----

/** An orange flying lizard with two huge wings, a black zigzag along its back, a round head on a
    long neck, a pointed tail and claws that carry guinea pigs away (pterosaur.js). */
function buildPterosaur(variant, isNear) {
  const figure = new Figure(isNear);
  const orange = '#f08a2a';
  const dark = '#c7641a';
  const light = '#ffd79a';
  const body = figure.bone('body', [0, 0, 0]);
  const neck = figure.bone('neck', [0, 0.08, 0.6], body);
  const head = figure.bone('head', [0, 0.3, 1.25], neck);
  const jaw = figure.bone('jaw', [0, 0.25, 1.4], head);
  const tail = figure.chain('tail', [[0, 0, -0.75], [0, -0.02, -1.15], [0, 0, -1.7]], body);
  moves(body, 'flap', 'x', 0.05, 1.2, 3);
  moves(neck, 'flap', 'x', 0.07, 2.4, 3);
  moves(head, 'flap', 'x', -0.08, 2.4, 3);
  moves(jaw, 'wave', 'x', 0.09, 0, 1.4, { rest: [0.1, 0, 0] });
  moves(tail[0], 'flap', 'x', 0.1, 0, 3);
  moves(tail[1], 'flap', 'x', 0.14, -1, 3);

  const clay = figure.clay({ cell: 0.052, melt: 0.13, feel: { ...FEELS.scales, repeats: 1.9 },
    shade: 0.45 });
  clay.ball(body, [0, 0, 0], [0.33, 0.27, 0.72], orange);
  clay.ball(body, [0, 0.05, 0.35], [0.36, 0.25, 0.36], orange);
  clay.tube([body, ...tail], [[0, 0, -0.5], [0, 0, -0.8], [0, -0.02, -1.2], [0, 0, -1.75]],
    [0.22, 0.16, 0.1, 0.02], orange);
  clay.tube([body, neck], [[0, 0.03, 0.4], [0, 0.12, 0.78], [0, 0.32, 1.25]], [0.2, 0.135, 0.125],
    orange);
  clay.ball(head, [0, 0.36, 1.4], [0.24, 0.23, 0.29], orange, { melt: 0.1 });
  clay.limb(head, [0, 0.33, 1.55], [0, 0.24, 2.12], 0.13, 0.055, dark, { melt: 0.12 });
  clay.limb(head, [0, 0.5, 1.33], [0, 0.72, 0.98], 0.1, 0.025, dark, { melt: 0.1 });        // crest
  for (const side of [-1, 1]) {
    clay.limb(head, [side * 0.14, 0.5, 1.4], [side * 0.11, 0.47, 1.6], 0.045, 0.03, orange,
      { melt: 0.05 });
    clay.hollow([side * 0.05, 0.345, 1.9], [0.02, 0.018, 0.05], '#5a2a0c', { melt: 0.01 });
    // Short legs that hang below, with four claws each
    const leg = figure.limb('talon', [side * 0.17, -0.12, -0.35], body);
    moves(leg, 'wave', 'x', 0.12, side, 1.8);
    clay.tube(leg, [[side * 0.16, -0.08, -0.35], [side * 0.2, -0.4, -0.25],
      [side * 0.18, -0.66, -0.38]], [0.13, 0.07, 0.05], dark, { melt: 0.1 });
    const claws = figure.shapes(leg, 'horn');
    for (const [turn, ahead] of [[-0.5, 1], [0, 1], [0.5, 1], [0, -1]]) {
      const [x, z] = [Math.sin(turn), Math.cos(turn) * ahead];
      const [footX, footY, footZ] = [side * 0.18, -0.68, -0.38];
      claws.tube([[footX, footY, footZ], [footX + x * 0.1, footY - 0.02, footZ + z * 0.11],
        [footX + x * 0.13, footY - 0.13, footZ + z * 0.14]], 0.036, '#3a2418', 0.006);
    }
  }
  clay.hollow([0, 0.15, 1.95], [0.3, 0.085, 0.55], '#a3203c', { melt: 0.02 });
  clay.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.25, 0.25, color);
    if (z < 1.3) {
      color.lerp(new THREE.Color(light), 0.8 * smoothstep(-0.35, -0.75, normal.y));
    }
    // The black zigzag along its back, as in the drawing
    const part = Math.abs((((z + 5) / 0.36) % 1) - 0.5) * 2;
    const wide = lerp(0.08, 0.3, smoothstep(-1.7, -0.5, z)) * lerp(1, 0.6, smoothstep(0.6, 1, z));
    const away = Math.abs(x - (part - 0.5) * wide);
    const isBack = smoothstep(0.1, 0.4, normal.y) * smoothstep(1.25, 1.1, z);
    color.lerp(new THREE.Color(BLACK), 0.95 * isBack * smoothstep(0.055, 0.02, away * 0.8));
  });
  const jawClay = figure.clay({ cell: 0.045, melt: 0.05, feel: 'horn' });
  jawClay.limb(jaw, [0, 0.21, 1.42], [0, 0.14, 2.02], 0.1, 0.035, dark);
  const teeth = figure.shapes(head, 'horn');
  for (const side of [-1, 1]) {
    const row = [];
    for (let k = 0; k < 6; k += 1) {
      row.push([side * lerp(0.1, 0.045, k / 5), 0.225 - k * 0.004, lerp(1.62, 2.08, k / 5)]);
    }
    addTeeth(teeth, row, [0, -0.06, 0], 0.017);
  }
  addEyes(figure, head, { middle: [0, 0.42, 1.5], apart: 0.165, size: 0.085, turn: 0.75,
    look: [-0.25, 0], iris: '#ffd21f', pupil: [0.9, 0.45], lid: orange, open: 0.6, angry: 0.25,
    feel: 'scales' });

  const folded = figure.bone('foldedWings', [0, 0, 0], body);
  moves(folded, 'wave', 'x', 0, 0, 1, { isFolded: true });
  for (const side of [-1, 1]) {
    addPterosaurWing(figure, body, side, orange, dark);
    addFoldedWing(figure, folded, side, orange, dark);
  }
  return figure.finish(1.4);
}

/** The arm of a Flugsaurier: from the shoulder back to the elbow and forward to the wrist. There
    are three small fingers with claws, and the fourth one is so long that it holds the whole wing.
    All places are those of the left side: [out, up, ahead]. */
const WING_ARM = [[0.2, 0.08, 0.4], [0.74, 0.13, 0.16], [1.5, 0.17, 0.72]];
const WING_FINGER = [[1.5, 0.17, 0.72], [2.35, 0.15, 0.66], [3.1, 0.09, 0.38], [3.75, 0.01, -0.03],
  [4.25, -0.07, -0.56]];
/** The skin of the wing: its front edge goes from the neck to the wrist and along the finger, its
    back edge from the hip in a hollow curve to the tip. */
const WING_FRONT = [[0.12, 0.05, 0.66], [0.8, 0.12, 0.72], ...WING_FINGER];
const WING_BACK = [[0.12, -0.02, -0.74], [0.8, 0.02, -0.56], [1.5, 0.03, -0.42], [2.3, 0.02, -0.3],
  [3.05, -0.01, -0.24], [3.72, -0.04, -0.34], [4.25, -0.07, -0.58]];

/** A curve through some places [out, up, ahead], on the right or on the left side. */
function wingCurve(places, side) {
  return new THREE.CatmullRomCurve3(places.map(([out, up, ahead]) =>
    new THREE.Vector3(side * out, up, ahead)));
}

/** The color of the wing skin: thin and light, with fine fibers that keep it stiff. along: from
    the body to the tip, across: from the back edge to the front, both from 0 to 1. */
function paintWingSkin(color, dark, along, across) {
  const fibers = Math.abs(Math.sin((along * 8 + across * 1.1) * Math.PI));
  color.lerp(new THREE.Color('#ffc06a'), 0.55 * smoothstep(0, 0.3, across)
    * smoothstep(1, 0.6, across));
  color.lerp(dark, 0.4 * smoothstep(0.55, 0.05, fibers) * smoothstep(0.05, 0.25, along));
  color.lerp(dark, 0.75 * Math.max(smoothstep(0.1, 0, across), smoothstep(0.86, 1, along)));
  color.multiplyScalar(0.86 + 0.28 * valueNoise(along * 9, across * 5, 31));
}

/** A wing like those of the real ones, long and narrow. It bends at the wrist. */
function addPterosaurWing(figure, body, side, color, darkColor) {
  const dark = new THREE.Color(darkColor);
  const [shoulder, elbow, wrist] = WING_ARM.map(([out, up, ahead]) => [side * out, up, ahead]);
  const bones = addWingBones(figure, body, side, shoulder, wrist,
    { amount: 0.4, speed: 3, outer: 0.6, fold: 0.7, isOpen: true });
  const alongWing = (x) => (x * side - WING_ARM[0][0]) / (WING_ARM[2][0] - WING_ARM[0][0]);
  const front = wingCurve(WING_FRONT, side);
  const back = wingCurve(WING_BACK, side);
  const skin = figure.bentShapes(bones, alongWing, 'leather');
  skin.sheet(36, 10, color, {
    at: (u, v) => {
      const across = (v + 1) / 2;
      const place = back.getPoint(u).lerp(front.getPoint(u), across);
      place.y += 0.13 * Math.sin(across * Math.PI) * (1 - u) ** 0.6;           // the air fills it
      return place.toArray();
    },
    thick: () => 0.012,
    paint: (u, v, mixed) => paintWingSkin(mixed, dark, u, (v + 1) / 2),
  });
  const arm = figure.bentShapes(bones, alongWing, 'scales');
  arm.tube([shoulder, elbow, wrist], [0.13, 0.095, 0.075], darkColor);
  const finger = wingCurve(WING_FINGER, side);
  arm.tube(finger.getPoints(8).map((point) => point.toArray()),
    [0.075, 0.06, 0.066, 0.05, 0.054, 0.04, 0.042, 0.028, 0.012], darkColor);
  arm.feel = 'horn';
  for (const spread of [-1, 0, 1]) {
    const [x, y, z] = [wrist[0] + side * spread * 0.06, wrist[1], wrist[2] + 0.03];
    arm.tube([[x, y, z], [x + side * spread * 0.04, y + 0.02, z + 0.15],
      [x + side * spread * 0.05, y - 0.07, z + 0.23]], 0.032, '#3a2418', 0.005);
  }
}

/** The same wing at rest: the elbow at the hip, the wrist at the neck, and the long finger points
    back over its tail. The skin hangs from it down to the body. */
function addFoldedWing(figure, bone, side, color, darkColor) {
  const dark = new THREE.Color(darkColor);
  const wrist = [0.46, 0.08, 0.66];
  const finger = [wrist, [0.52, 0.34, 0], [0.48, 0.56, -0.7], [0.4, 0.7, -1.3], [0.3, 0.76, -1.9]];
  const upper = wingCurve(finger, side);
  const lower = wingCurve([[0.44, 0.0, 0.6], [0.44, -0.04, 0.05], [0.33, -0.02, -0.5],
    [0.3, 0.28, -1.1], [0.29, 0.72, -1.88]], side);
  const skin = figure.shapes(bone, 'leather');
  skin.sheet(16, 5, color, {
    at: (u, v) => {
      const across = (v + 1) / 2;
      const place = lower.getPoint(u).lerp(upper.getPoint(u), across);
      place.x += side * 0.05 * Math.sin(across * Math.PI * 3) * (1 - u);       // it hangs in folds
      return place.toArray();
    },
    thick: () => 0.014,
    paint: (u, v, mixed) => paintWingSkin(mixed, dark, u * 0.8, (v + 1) / 2),
  });
  const arm = figure.shapes(bone, 'scales');
  const onSide = ([out, up, ahead]) => [side * out, up, ahead];
  arm.tube([[0.22, 0.08, 0.38], [0.45, 0.0, -0.24], [0.5, 0.0, 0.2], wrist].map(onSide),
    [0.13, 0.095, 0.085, 0.075], darkColor);
  arm.tube(finger.map(onSide), [0.075, 0.066, 0.054, 0.042, 0.012], darkColor);
  arm.feel = 'horn';
  for (const spread of [-1, 0, 1]) {
    arm.tube([[0.47, 0.05 + spread * 0.03, 0.7], [0.48, 0.03 + spread * 0.05, 0.83],
      [0.47, -0.05 + spread * 0.05, 0.88]].map(onSide), 0.032, '#3a2418', 0.005);
  }
}


// ----- Rumpelvogel -----

/** A round feather from root to its tip, slightly bent, with a shaft in its middle. */
function addFeather(shapes, root, tip, width, color, bend = 0.1) {
  const way = new THREE.Vector3(...tip).sub(new THREE.Vector3(...root));
  const side = new THREE.Vector3(0, 1, 0).cross(way).normalize();
  if (side.lengthSq() < 0.01) {
    side.set(1, 0, 0);
  }
  const up = way.clone().normalize().cross(side);
  const light = new THREE.Color(WHITE);
  shapes.sheet(12, 6, color, {
    at: (u, v) => {
      const wide = v * width * Math.sin(Math.PI * (0.12 + 0.8 * u ** 1.1)) ** 0.7;
      const lift = bend * way.length() * Math.sin(u * Math.PI) - 0.6 * wide * wide / width;
      return [root[0] + way.x * u + side.x * wide + up.x * lift,
        root[1] + way.y * u + side.y * wide + up.y * lift,
        root[2] + way.z * u + side.z * wide + up.z * lift];
    },
    thick: (u, v) => 0.004 + 0.012 * smoothstep(0.25, 0, Math.abs(v)) * (1 - u),
    paint: (u, v, mixed) => {
      mixed.lerp(light, 0.4 * smoothstep(0.2, 0.05, Math.abs(v)));
      const barbs = Math.sin((u * 26 - Math.abs(v) * 5) * 1.0);
      mixed.multiplyScalar(0.78 + 0.3 * u + 0.09 * barbs);
    },
  });
}

/** A red bird with three points on its head and yellow flames between them, one light blue and
    one pink wing of round feathers, and thin black legs. */
function buildFlameBird(variant, isNear) {
  const figure = new Figure(isNear);
  const red = '#e8262d';
  const body = figure.bone('body', [0, 0, 0]);
  const head = figure.bone('head', [0, 0.2, 0.05], body);
  moves(body, 'flap', 'x', 0.06, 1, 8);
  moves(head, 'flap', 'x', -0.07, 1, 8);
  const clay = figure.clay({ cell: 0.043, melt: 0.08, feel: { ...FEELS.coat, repeats: 4 },
    shade: 0.45 });
  clay.ball(body, [0, -0.08, 0], [0.33, 0.38, 0.31], red);
  clay.ball(head, [0, 0.22, 0.04], [0.34, 0.31, 0.28], red);
  // Three tall points, as in the drawing
  for (const [x, z, lean, top, radius] of [[-0.2, 0, -0.1, 0.74, 0.12],
    [0, -0.03, 0.02, 0.68, 0.11], [0.2, 0, 0.1, 0.76, 0.12]]) {
    clay.limb(head, [x, 0.34, z], [x + lean, top, z - 0.02], radius, 0.036, red);
  }
  clay.stain([0, -0.16, 0.26], [0.2, 0.27, 0.16], '#ff7a52', { edge: 0.09 });
  clay.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.1, 0.3, color);
  });
  const fire = figure.clay({ cell: 0.04, melt: 0.05, material: FIRE_MATERIAL, shade: 0,
    feel: { pattern: [0, 0, 0, 0], repeats: 8, gloss: 0 } });
  for (const [x, top, radius] of [[-0.1, 0.84, 0.075], [0.1, 0.88, 0.08], [0, 0.96, 0.08]]) {
    fire.tube(head, [[x, 0.42, -0.02], [x * 1.05, 0.6, -0.02], [x * 0.9, top, -0.04]],
      [radius, radius * 0.95, 0.024], WHITE, { melt: 0.02 });
  }
  fire.paint((x, y, z, normal, color) => {
    color.setScalar(clamp(1.25 - (y - 0.45) * 1.3, 0.35, 1));
  });
  fire.layers({ count: isNear ? 9 : 3, comb: [0, 1, 0], length: (x, y) => 0.07
    * smoothstep(1, 0.7, y) + 0.01 });

  const hard = figure.shapes(head, 'horn');
  hard.tube([[0, 0.17, 0.27], [0, 0.17, 0.38], [0, 0.12, 0.45]], 0.062, '#ff9d1f', 0.01);
  hard.tube([[0, 0.12, 0.27], [0, 0.105, 0.35], [0, 0.09, 0.39]], 0.042, '#d97a12', 0.008);
  addEyes(figure, head, { middle: [0, 0.29, 0.235], apart: 0.13, size: 0.085, turn: 0.42,
    iris: '#6a3a1c', lid: red, open: 0.85, feel: 'coat' });

  // Thin black legs with three long toes; they swing a little while it flies
  for (const side of [-1, 1]) {
    const leg = figure.limb('leg', [side * 0.13, -0.42, 0], body);
    moves(leg, 'wave', 'x', 0.14, side, 3.1, { rest: [0.35, 0, 0] });
    const thin = figure.shapes(leg, 'leather');
    thin.tube([[side * 0.13, -0.36, 0], [side * 0.14, -0.64, 0.04], [side * 0.14, -0.91, 0]],
      [0.036, 0.024, 0.02], '#2a262c');
    thin.ball(0.027, '#2a262c', [side * 0.14, -0.64, 0.04]);
    for (const [turn, ahead] of [[-0.55, 1], [0, 1], [0.55, 1], [0, -0.7]]) {
      const [x, z] = [Math.sin(turn), Math.cos(turn) * ahead];
      thin.tube([[side * 0.14, -0.9, 0], [side * 0.14 + x * 0.08, -0.905, z * 0.09],
        [side * 0.14 + x * 0.14, -0.94, z * 0.15]], 0.016, '#2a262c', 0.005);
    }
  }
  const tail = figure.bone('tail', [0, -0.2, -0.26], body);
  moves(tail, 'flap', 'x', 0.12, 0, 8);
  const tailFeathers = figure.shapes(tail, 'hair');
  for (const turn of [-0.5, -0.25, 0, 0.25, 0.5]) {
    addFeather(tailFeathers, [Math.sin(turn) * 0.05, -0.2, -0.24], [Math.sin(turn) * 0.42,
      -0.34 - 0.05 * Math.cos(turn * 3), -0.24 - Math.cos(turn) * 0.4], 0.065, red);
  }

  for (const side of [-1, 1]) {
    const bones = addWingBones(figure, body, side, [side * 0.28, 0.08, 0],
      [side * 0.62, 0.12, 0.02], { amount: 0.6, speed: 8 });
    const alongWing = (x) => (x * side - 0.28) / 0.34;
    const feathers = figure.bentShapes(bones, alongWing, 'hair');
    const color = side < 0 ? '#79cdfb' : '#f58ae6';
    // Large round feathers that fan out, over them a row of short ones
    for (let k = 0; k < 7; k += 1) {
      const angle = lerp(0.62, -1.15, k / 6);
      const long = 0.78 - 0.16 * Math.abs(k - 2.2) / 3;
      const root = [side * (0.34 - 0.012 * k), 0.1 - 0.006 * k, 0.03 - 0.02 * k];
      addFeather(feathers, root, [root[0] + side * Math.cos(angle) * long, 0.06,
        root[2] + Math.sin(angle) * long], 0.115, color, 0.07);
    }
    for (let k = 0; k < 5; k += 1) {
      const angle = lerp(0.5, -1.0, k / 4);
      const root = [side * 0.27, 0.135, 0.06 - 0.04 * k];
      addFeather(feathers, root, [root[0] + side * Math.cos(angle) * 0.42, 0.13,
        root[2] + Math.sin(angle) * 0.42], 0.09, color, 0.1);
    }
  }
  return figure.finish(0.5);
}


// ----- Schmetterling -----

/** Large round pink wings with black stripes, and a thick black furry body. */
function buildButterfly(variant, isNear) {
  const figure = new Figure(isNear);
  const body = figure.bone('body', [0, 0, 0]);
  const clay = figure.clay({ cell: 0.017, melt: 0.022, feel: { ...FEELS.coat, repeats: 12 },
    shade: 0.3 });
  const black = '#2a2630';
  clay.ball(body, [0, 0, 0.06], [0.05, 0.05, 0.075], black);
  clay.ball(body, [0, 0.012, 0.165], [0.047, 0.045, 0.045], black);
  clay.tube(body, [[0, 0, 0.02], [0, -0.008, -0.12], [0, -0.022, -0.27]], [0.042, 0.042, 0.014],
    black);
  clay.paint((x, y, z, normal, color) => {
    color.lerp(new THREE.Color('#5a4a6c'), 0.6 * smoothstep(0.5, 0.95, Math.sin(z * 90))
      * smoothstep(0, -0.05, z));
  });
  const feelers = figure.shapes(body, 'smooth');
  for (const side of [-1, 1]) {
    feelers.tube([[side * 0.018, 0.045, 0.19], [side * 0.05, 0.12, 0.26],
      [side * 0.1, 0.165, 0.32]], 0.005, black, 0.003);
    feelers.ball(0.011, '#f0a0e8', [side * 0.102, 0.168, 0.323]);
    for (let k = 0; k < 3; k += 1) {
      feelers.tube([[side * 0.025, -0.03, 0.09 - k * 0.03], [side * 0.06, -0.055, 0.1 - k * 0.05],
        [side * 0.07, -0.1, 0.1 - k * 0.06]], 0.005, black, 0.003);
    }
  }
  addEyes(figure, body, { middle: [0, 0.03, 0.195], apart: 0.028, size: 0.021, turn: 0.55,
    iris: '#6a3a8c' });

  const dark = new THREE.Color('#1d1a22');
  const light = new THREE.Color('#ffd0fb');
  for (const side of [-1, 1]) {
    const bones = addWingBones(figure, body, side, [side * 0.035, 0.015, 0.03],
      [side * 0.24, 0.02, 0.03], { amount: 0.85, speed: 11, outer: 0.25 });
    const wing = figure.bentShapes(bones, (x) => (x * side - 0.035) / 0.2, 'smooth');
    // A big round wing. Its net lies along the stripes: u goes outward, v ahead
    const outOf = (u) => 0.03 + 0.47 * u;
    const half = (u) => 0.31 * Math.sqrt(Math.max(0, 1 - ((u - 0.54) / 0.56) ** 2)) ** 0.8;
    const stripes = 5;
    wing.sheet(30, 24, '#e07be8', {
      at: (u, v) => [side * outOf(u), 0.015 + 0.03 * u - 0.03 * u * v * v,
        0.03 * (1 - u) - 0.01 + v * half(u)],
      thick: () => 0.0025,
      paint: (u, v, color) => {
        const cloud = valueNoise(u * 7, v * 1.5 + side * 3, 12);
        color.lerp(light, 0.65 * smoothstep(0.25, 0.75, cloud));
        // Stripes along the body, one line across and a dark rim, as in the drawing
        const row = u * stripes;
        const isStripe = Math.abs(row - Math.round(row)) < 0.05 && Math.round(row) > 0;
        const isAcross = Math.abs(v + 1 / 3) < 0.02;
        const isRim = u > 0.98 || Math.abs(v) > 0.98;
        if (isStripe || isAcross || isRim) {
          color.copy(dark);
        }
      },
    });
  }
  return figure.finish(0.2);
}
