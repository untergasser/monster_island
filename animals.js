/*
 * Peaceful animals and strange walkers: the Flugzeugwesen, the horse and the guinea pigs, and
 * swords, meat and the glass case. They are built like the monsters in monsters.js.
 */
'use strict';


// ----- Flugzeugwesen -----

/** A pink airplane that walks on four grey legs, with a dark nose, tail fins and a smiling white
    head on top, as in the drawing. */
function buildPlaneCreature(variant, isNear) {
  const figure = new Figure(isNear);
  const pink = '#f2708f';
  const grey = '#8d8d95';
  const body = figure.bone('body', [0, 1.2, 0]);
  const head = figure.bone('head', [0, 1.5, 0.45], body);
  const nose = figure.bone('nose', [0, 1.17, 1.5], body);
  moves(body, 'walk', 'z', 0.03, 0);
  moves(head, 'wave', 'z', 0.07, 0, 1.7);
  moves(nose, 'spin', 'z', 0, 0, 5);

  const paint = { pattern: [0, 0, 0, 0.12], repeats: 3, gloss: 0.6 };
  const clay = figure.clay({ cell: 0.065, melt: 0.09, feel: paint, shade: 0.4 });
  clay.tube(body, [[0, 1.3, -1.5], [0, 1.25, -0.8], [0, 1.2, 0.2], [0, 1.18, 1.0], [0, 1.17, 1.42]],
    [0.1, 0.24, 0.34, 0.33, 0.2], pink);
  // Short wings, a tail fin and the small wings beside it
  for (const side of [-1, 1]) {
    clay.tube(body, [[side * 0.2, 1.2, 0.15], [side * 0.7, 1.24, 0.08], [side * 1.05, 1.28, 0.0]],
      [0.12, 0.085, 0.055], pink);
    clay.tube(body, [[side * 0.2, 1.2, -0.12], [side * 0.7, 1.24, -0.12],
      [side * 1.03, 1.28, -0.14]], [0.11, 0.075, 0.05], pink);
    clay.tube(body, [[side * 0.05, 1.34, -1.35], [side * 0.3, 1.36, -1.42],
      [side * 0.5, 1.38, -1.5]], [0.1, 0.06, 0.045], pink);
  }
  clay.tube(body, [[0, 1.35, -1.25], [0, 1.65, -1.45], [0, 1.92, -1.58]], [0.12, 0.075, 0.045],
    pink);
  clay.tube(body, [[0, 1.35, -1.45], [0, 1.65, -1.58], [0, 1.88, -1.66]], [0.09, 0.06, 0.04], pink);
  clay.hollow([0, 1.6, 0.42], [0.27, 0.2, 0.33], '#7a2a40', { melt: 0.03 });         // the cockpit
  const deep = new THREE.Color('#c2456a');
  clay.paint((x, y, z, normal, color) => {
    // Seams between the metal plates, and a white stripe along its side
    for (const seam of [-0.95, -0.45, 0.55, 1.05]) {
      color.lerp(deep, 0.75 * smoothstep(0.035, 0.012, Math.abs(z - seam)));
    }
    const isSide = smoothstep(0.55, 0.75, Math.abs(normal.x)) * smoothstep(0.42, 0.38, Math.abs(x));
    color.lerp(new THREE.Color('#fff4f4'), 0.9 * isSide
      * smoothstep(0.05, 0.03, Math.abs(y - 1.08 - 0.02 * z)));
  });
  const details = figure.shapes(body, 'wet');
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k += 1) {
      // Round windows with a rim
      const z = -0.72 + k * 0.24;
      const place = [side * clay.front(0, 1.27, 0.01), 1.27, z];
      const wide = 0.3 + 0.035 * Math.min(k, 2);
      place[0] = side * (wide - 0.045);
      details.add(new THREE.TorusGeometry(0.062, 0.014, 8, 18), '#d9d9e2', place,
        [0, side * Math.PI / 2 - side * 0.05, 0]);
      details.ball(0.058, '#8fd0f5', place, [0.35, 1, 1]);
    }
    details.ball(0.045, side < 0 ? '#ff3b30' : '#35c759', [side * 1.09, 1.285, -0.06],
      [0.8, 0.8, 1.2]);
  }
  details.feel = 'metal';
  const screws = 10;
  for (let k = 0; k < screws; k += 1) {
    const angle = (k / screws) * Math.PI * 2;
    details.ball(0.014, '#d9d9e2', [Math.sin(angle) * 0.275, 1.175 + Math.cos(angle) * 0.275, 1.23],
      [1, 1, 0.6]);
  }

  // The dark nose with its propeller
  const front = figure.shapes(nose, 'metal');
  front.lathe([[0.17, -0.02], [0.16, 0.06], [0.11, 0.16], [0.05, 0.22], [0, 0.235]], '#35333a',
    [0, 1.17, 1.5], [Math.PI / 2, 0, 0]);
  for (let k = 0; k < 3; k += 1) {
    const angle = (k / 3) * Math.PI * 2;
    const [side, up] = [Math.sin(angle), Math.cos(angle)];
    front.sheet(10, 5, '#4a4850', {
      at: (u, v) => {
        const out = 0.09 + 0.36 * u;
        const wide = 0.055 * v * Math.sin(Math.PI * (0.2 + 0.7 * u)) ** 0.6;
        return [side * out + up * wide, 1.17 + up * out - side * wide, 1.56 + wide * 0.55];
      },
      thick: () => 0.008,
      paint: (u, v, color) => {
        color.lerp(new THREE.Color('#ffd23a'), smoothstep(0.86, 0.9, u));
      },
    });
  }

  const face = figure.clay({ cell: 0.05, melt: 0.05, feel: 'skin', shade: 0.35 });
  face.ball(head, [0, 1.72, 0.45], [0.27, 0.28, 0.26], '#fff8f2');
  face.ball(head, [0, 1.7, 0.71], [0.04, 0.035, 0.04], '#ffe0d6', { melt: 0.03 });
  for (const side of [-1, 1]) {
    face.stain([side * 0.17, 1.65, 0.65], [0.065, 0.045, 0.07], BLUSH, { edge: 0.035 });
  }
  addEyes(figure, head, { middle: [0, 1.775, 0.63], apart: 0.1, size: 0.078, turn: 0.3,
    iris: '#3a78c8', lid: '#fff0e6', open: 0.95 });
  const marks = figure.shapes(head, 'wet');
  addMouth(marks, (x, y) => face.front(x, y, 2), { middle: [0, 1.63], width: 0.2, smile: 0.45,
    open: 0.35, teeth: 0.32 });
  // A leather cap with pilot goggles pushed up on it
  const cap = figure.shapes(head, 'leather');
  cap.lathe([[0.27, 0.05], [0.292, 0.08], [0.285, 0.14], [0.24, 0.22], [0.15, 0.285], [0, 0.31]],
    '#7a4a28', [0, 1.72, 0.43], [-0.2, 0, 0], [1, 1, 0.97]);
  for (const side of [-1, 1]) {
    cap.add(new THREE.TorusGeometry(0.06, 0.017, 8, 18), '#d9b04a', [side * 0.075, 1.935, 0.62],
      [-0.75, side * 0.15, 0]);
    cap.feel = 'wet';
    cap.ball(0.057, '#a8dcf5', [side * 0.075, 1.935, 0.62], [1, 1, 0.35], [-0.75, side * 0.15, 0]);
    cap.feel = 'leather';
    cap.limb(0.045, [side * 0.268, 1.76, 0.42], [side * 0.255, 1.62, 0.44], '#7a4a28');
  }

  const legs = figure.clay({ cell: 0.05, melt: 0.05, feel: 'metal', shade: 0.4 });
  for (const z of [0.6, -0.55]) {
    for (const side of [-1, 1]) {
      const isFront = z > 0;
      const phase = (side < 0) === isFront ? 0 : Math.PI;
      const knee = [side * 0.27, 0.58, z + (isFront ? 0.04 : -0.06)];
      const [leg, shin, foot] = figure.leg(side, [[side * 0.2, 1.05, z], knee,
        [side * 0.28, 0.12, z]], body, { amount: 0.42, bend: 0.7, phase });
      legs.tube([leg, shin], [[side * 0.19, 1.05, z], knee, [side * 0.28, 0.12, z]],
        [0.105, 0.075, 0.06], grey);
      legs.ball(shin, knee, 0.088, '#6f6f78');
      legs.ball(foot, [side * 0.28, 0.07, z + 0.05], [0.1, 0.07, 0.15], '#5c5c64');
    }
  }
  return figure.finish(0.85);
}


// ----- Pferd -----

/** A brown horse with a thick black mane that stands up, a big black tail and grey hooves. */
function buildHorse(variant, isNear) {
  const figure = new Figure(isNear);
  const brown = '#b8642a';
  const dark = new THREE.Color('#6d3515');
  const black = '#2a2224';
  const body = figure.bone('body', [0, 1.3, 0]);
  const neck = figure.bone('neck', [0, 1.5, 0.7], body);
  const middle = figure.bone('neckTop', [0, 1.85, 1.0], neck);
  const head = figure.bone('head', [0, 2.12, 1.18], middle);
  // While it grazes, its neck goes down and its head hangs from it
  moves(neck, 'walk', 'x', 0.05, 0, 2, { grazes: 1.6 });
  moves(middle, 'walk', 'x', -0.03, 0.6, 2, { grazes: 0.3 });
  moves(head, 'wave', 'x', 0.06, 0, 0.8, { grazes: -0.7 });

  const clay = figure.clay({ cell: 0.065, melt: 0.16, feel: { ...FEELS.coat, repeats: 4,
    gloss: 0.3 }, shade: 0.45 });
  clay.ball(body, [0, 1.32, 0.02], [0.335, 0.375, 0.75], brown);                      // barrel
  clay.ball(body, [0, 1.36, 0.55], [0.32, 0.4, 0.38], brown);                         // shoulders
  clay.ball(body, [0, 1.41, -0.6], [0.345, 0.37, 0.42], brown);                       // croup
  clay.ball(body, [0, 1.24, 0.82], [0.2, 0.24, 0.17], brown);                         // chest
  clay.tube([neck, middle], [[0, 1.45, 0.62], [0, 1.82, 0.95], [0, 2.14, 1.17]],
    [0.29, 0.205, 0.15], brown);
  clay.tube([neck, middle], [[0, 1.6, 0.5], [0, 1.98, 0.84], [0, 2.22, 1.08]], [0.2, 0.13, 0.1],
    brown);
  // The head: forehead, cheeks, a long nose, a soft muzzle with nostrils and lips
  clay.ball(head, [0, 2.19, 1.25], [0.135, 0.145, 0.18], brown, { melt: 0.1 });
  clay.limb(head, [0, 2.17, 1.3], [0, 1.94, 1.68], 0.125, 0.088, brown, { melt: 0.1 });
  clay.limb(head, [0, 2.07, 1.25], [0, 1.9, 1.6], 0.115, 0.07, brown, { melt: 0.08 });
  clay.ball(head, [0, 1.915, 1.7], [0.088, 0.085, 0.1], '#8a4a20', { melt: 0.06 });
  clay.ball(head, [0, 1.85, 1.66], [0.062, 0.05, 0.075], '#8a4a20', { melt: 0.04 });
  clay.groove([[-0.09, 1.88, 1.7], [0, 1.868, 1.795], [0.09, 1.88, 1.7]], 0.009, '#4a2412',
    { melt: 0.01 });
  for (const side of [-1, 1]) {
    clay.ball(head, [side * 0.085, 2.06, 1.28], [0.06, 0.1, 0.12], brown, { melt: 0.06 });
    clay.limb(head, [side * 0.1, 2.235, 1.31], [side * 0.095, 2.2, 1.42], 0.032, 0.024, brown,
      { melt: 0.04 });
    clay.hollow([side * 0.05, 1.94, 1.785], [0.022, 0.028, 0.03], '#2a1408', { melt: 0.015 });
    // Pointed ears that turn now and then
    const ear = figure.bone('ear', [side * 0.075, 2.31, 1.2], head);
    moves(ear, 'wave', 'y', 0.25, side * 2, 1.1);
    const shell = figure.shapes(ear, 'coat');
    shell.sheet(10, 8, brown, {
      at: (u, v) => {
        const wide = 0.05 * v * Math.sin(Math.PI * (0.25 + 0.75 * u)) ** 0.75;
        return [side * (0.075 + 0.015 * u) + wide, 2.29 + 0.19 * u,
          1.19 + 14 * wide * wide * (1 - 0.4 * u) + 0.02 * u];
      },
      thick: () => 0.008,
      paint: (u, v, color, isFront) => {
        if (isFront) {
          color.lerp(new THREE.Color('#d9a07a'), 0.6 * (1 - v * v));
        } else {
          color.lerp(dark, 0.3 * u);
        }
      },
    });
  }
  // Legs with elbow, knee and fetlock, dark toward the hooves
  for (const isFront of [true, false]) {
    for (const side of [-1, 1]) {
      const phase = (side < 0) === isFront ? 0 : Math.PI;
      const x = side * (isFront ? 0.19 : 0.2);
      const z = isFront ? 0.58 : -0.66;
      const hip = [x, 1.18, z];
      const knee = isFront ? [x, 0.62, z + 0.03] : [x, 0.66, z - 0.16];
      const ankle = [x, 0.2, isFront ? z + 0.02 : z - 0.06];
      const [leg, shin, foot] = figure.leg(side, [hip, knee, ankle], body,
        { amount: 0.4, bend: 0.75, phase });
      if (isFront) {
        clay.tube([leg, leg, shin, shin], [[x, 1.2, z], [x, 0.9, z], knee, [x, 0.4, z + 0.02],
          ankle], [0.17, 0.105, 0.078, 0.05, 0.058], brown, { melt: 0.12, joint: 0.5 });
      } else {
        clay.tube([leg, leg, shin, shin], [[x, 1.28, z + 0.05], [x, 0.95, z + 0.06], knee,
          [x, 0.42, z - 0.1], ankle], [0.25, 0.15, 0.085, 0.052, 0.06], brown,
        { melt: 0.14, joint: 0.5 });
      }
      clay.limb(foot, ankle, [x, 0.11, ankle[2] + 0.05], 0.056, 0.06, brown, { melt: 0.05 });
      const hoof = figure.shapes(foot, 'horn');
      hoof.lathe([[0, 0], [0.09, 0], [0.093, 0.012], [0.07, 0.1], [0.062, 0.112], [0, 0.112]],
        '#75727a', [x, 0, ankle[2] + 0.06], [0, 0, 0], [0.95, 1, 1.08], 16);
    }
  }
  const light = new THREE.Color('#d99a62');
  const night = new THREE.Color('#3a2218');
  clay.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.3, 0.18, color);
    if (z < 0.9 && y > 0.9) {
      color.lerp(light, 0.65 * smoothstep(-0.3, -0.85, normal.y));
    }
    color.lerp(night, 0.8 * smoothstep(0.72, 0.4, y));
    // A white blaze on its face
    const isFace = smoothstep(1.3, 1.36, z) * smoothstep(0.035, 0.015, Math.abs(x))
      * smoothstep(0.1, 0.4, normal.y) * smoothstep(1.72, 1.66, z);
    color.lerp(new THREE.Color('#fff6ea'), isFace);
  });
  addEyes(figure, head, { middle: [0, 2.185, 1.355], apart: 0.105, size: 0.042, turn: 1.0,
    look: [-0.35, 0], iris: '#3a2010', pupil: [1.1, 0.85], lid: brown, open: 0.95, feel: 'coat' });

  // The mane: thick tufts that stand up along the neck, and a forelock between the ears
  const hair = figure.clay({ cell: 0.045, melt: 0.03, feel: 'hair', shade: 0.5 });
  for (let k = 0; k < 11; k += 1) {
    const t = k / 10;
    const root = [0.025 * Math.sin(k * 2.4), lerp(1.76, 2.3, t), lerp(0.42, 1.1, t)];
    const bone = t < 0.5 ? neck : middle;
    const long = 0.27 - 0.08 * Math.abs(t - 0.45);
    const lean = 0.09 * Math.sin(k * 1.9);
    hair.tube(bone, [[root[0], root[1] - 0.05, root[2] + 0.04], [root[0] + lean * 0.5,
      root[1] + long * 0.5, root[2] - long * 0.35], [root[0] + lean, root[1] + long * 0.85,
      root[2] - long * 0.85]], [0.055, 0.065, 0.014], black);
  }
  for (const lean of [-0.03, 0.02, 0.05]) {
    hair.tube(head, [[lean * 0.4, 2.31, 1.16], [lean, 2.33, 1.31], [lean * 1.4, 2.2, 1.41]],
      [0.04, 0.034, 0.01], black);
  }
  const tail = figure.chain('tail', [[0, 1.58, -0.98], [0, 1.25, -1.18], [0, 0.85, -1.22],
    [0, 0.45, -1.2]], body);
  tail.forEach((bone, k) => moves(bone, 'wave', 'z', 0.1 + 0.05 * k, -k * 0.9, 1.9));
  hair.tube([body, ...tail], [[0, 1.6, -0.9], [0, 1.58, -1.0], [0, 1.25, -1.18], [0, 0.85, -1.22],
    [0, 0.42, -1.2]], [0.05, 0.065, 0.115, 0.13, 0.02], black);
  for (const [x, z] of [[0.07, 0.03], [-0.07, 0.03], [0.04, -0.07], [-0.05, -0.06]]) {
    hair.tube(tail, [[x * 0.5, 1.52, -1.02 + z * 0.5], [x, 1.2, -1.18 + z],
      [x * 1.4, 0.8, -1.23 + z], [x * 1.7, 0.5, -1.22 + z]], [0.04, 0.07, 0.07, 0.012], black);
  }
  return figure.finish(0.75);
}


// ----- Meerschweinchen -----

/** A small animal with long soft fur in two colors: a round body without a neck, round ears,
    black eyes, a pink nose and short feet. */
function buildGuineaPig([fur, patch], isNear) {
  const figure = new Figure(isNear);
  const body = figure.bone('body', [0, 0.12, 0]);
  const head = figure.bone('head', [0, 0.17, 0.13], body);
  moves(body, 'walk', 'z', 0.07, 0);
  moves(head, 'wave', 'x', 0.06, 0, 2.6);
  const thick = isNear ? 0 : 0.012;
  const coat = figure.clay({ cell: 0.034, melt: 0.05, shade: 0.15, feel: isNear
    ? { pattern: [0, 0, 0, 0], repeats: 5, gloss: 0 } : { ...FEELS.coat, repeats: 8 },
  material: isNear ? FUR_MATERIAL : FIGURE_MATERIAL });
  coat.ball(body, [0, 0.122, -0.06], [0.122 + thick, 0.1 + thick, 0.165 + thick], fur);
  coat.ball(body, [0, 0.128, 0.05], [0.11 + thick, 0.096 + thick, 0.12 + thick], fur);
  coat.ball(head, [0, 0.152, 0.155], [0.088 + thick, 0.082 + thick, 0.095 + thick], fur);
  coat.ball(head, [0, 0.127, 0.225], [0.05, 0.046, 0.05], fur, { melt: 0.04 });
  const light = new THREE.Color(patch);
  coat.paint((x, y, z, normal, color) => {
    // A broad band around the middle, a stripe on the nose, and a light belly
    const wave = 0.02 * Math.sin(x * 40 + y * 30);
    const band = smoothstep(0.055, 0.04, Math.abs(z + 0.045 + wave));
    const nose = smoothstep(0.03, 0.018, Math.abs(x)) * smoothstep(0.1, 0.13, z);
    color.lerp(light, Math.max(band, nose, 0.8 * smoothstep(-0.5, -0.9, normal.y)));
    speckle(x, y, z, 0.05, 0.25, color);
  });
  if (isNear) {
    coat.layers({ count: 10, comb: [0, -0.35, -0.75], length: (x, y, z) =>
      lerp(0.035, 0.009, smoothstep(0.14, 0.2, z)) + 0.02 * smoothstep(-0.05, -0.18, z) });
  }
  const skin = figure.shapes(head, 'skin');
  const feet = figure.shapes(body, 'skin');
  for (const side of [-1, 1]) {
    // Round ears that hang to the side
    skin.sheet(8, 8, '#d08f7e', {
      at: (u, v) => {
        const wide = 0.04 * v * Math.sqrt(Math.max(0, 1 - (1.7 * u - 0.75) ** 2));
        return [side * (0.056 + 0.075 * u), 0.216 + 0.05 * u - 0.05 * u * u - 5 * wide * wide,
          0.118 + wide + 0.01 * u];
      },
      thick: () => 0.004,
      paint: (u, v, color) => {
        color.lerp(new THREE.Color('#8a5648'), 0.5 * smoothstep(0.5, 0.1, u));
      },
    });
    skin.feel = 'wet';
    skin.limb(0.0022, [side * 0.03, 0.125, 0.262], [side * 0.105, 0.137, 0.268], '#e8e0d8');
    skin.limb(0.0022, [side * 0.03, 0.119, 0.262], [side * 0.105, 0.114, 0.265], '#e8e0d8');
    skin.feel = 'skin';
    for (const z of [0.1, -0.13]) {
      feet.ball(0.027, '#e8a898', [side * 0.072, 0.018, z + 0.012], [0.8, 0.62, 1.4]);
      for (const toe of [-1, 0, 1]) {
        feet.ball(0.0095, '#e8a898', [side * 0.072 + toe * 0.014, 0.012, z + 0.05],
          [0.9, 0.8, 1.2]);
      }
    }
  }
  skin.feel = 'wet';
  skin.ball(0.016, '#e07a8a', [0, 0.14, 0.277], [1.2, 0.8, 0.7]);
  skin.limb(0.004, [0, 0.132, 0.279], [0, 0.11, 0.273], '#8a4048');
  addEyes(figure, head, { middle: [0, 0.18, 0.196], apart: 0.061, size: 0.026, turn: 0.85,
    look: [-0.3, 0], white: '#241a16', iris: null, pupil: [1, 0.1], lid: fur, open: 1.1,
    feel: 'coat' });
  return figure.finish(0.19);
}


// ----- Things: swords, meat, the glass case -----

/** A sword as in the drawing: a broad black blade with a round tip, a wide yellow guard with two
    black dots and a yellow handle. It hangs with its tip down; its guard is at y = 0. */
function addSwordShapes(shapes) {
  const gold = '#ffcf2a';
  shapes.feel = 'metal';
  // The blade: thick in the middle, sharp at its edges, with a light groove
  shapes.sheet(24, 10, '#34343c', {
    at: (u, v) => {
      const round = Math.max(0, (u - 0.84) / 0.16);
      const wide = 0.1 * (1 - 0.1 * u) * Math.sqrt(Math.max(0, 1 - round * round));
      return [v * wide, -0.02 - 0.86 * u, 0];
    },
    thick: (u, v) => 0.015 * (1 - Math.abs(v) ** 1.5) * (1 - 0.35 * u)
      - 0.004 * smoothstep(0.25, 0.1, Math.abs(v)) * smoothstep(0.85, 0.75, u) + 0.001,
    paint: (u, v, color) => {
      color.lerp(new THREE.Color('#9a9aa8'), 0.75 * smoothstep(0.72, 0.95, Math.abs(v)));
      color.lerp(new THREE.Color('#15151a'), 0.6 * smoothstep(0.25, 0.1, Math.abs(v)));
    },
  });
  shapes.softBox(0.46, 0.075, 0.075, 0.03, gold, [0, 0.02, 0]);
  for (const side of [-1, 1]) {
    shapes.ball(0.046, gold, [side * 0.235, 0.02, 0]);
    for (const face of [-1, 1]) {
      shapes.ball(0.019, '#1d1a1c', [side * 0.05, 0.02, face * 0.036], [1, 1, 0.5]);
    }
  }
  shapes.feel = 'leather';
  shapes.cylinder(0.03, 0.034, 0.24, '#d99a12', [0, 0.17, 0], [0, 0, 0], shapes.corners(14, 6));
  for (let k = 0; k < 6; k += 1) {
    shapes.add(new THREE.TorusGeometry(0.034, 0.009, 6, shapes.corners(16, 8)), gold,
      [0, 0.075 + k * 0.038, 0], [Math.PI / 2 + 0.22, 0, 0]);
  }
  shapes.feel = 'metal';
  shapes.ball(0.05, gold, [0, 0.315, 0], [1, 0.9, 1]);
  shapes.feel = 'wet';
  for (const face of [-1, 1]) {
    shapes.ball(0.022, '#e8262d', [0, 0.315, face * 0.04], [1, 1, 0.6]);
  }
}

/** The sword alone as one shape, for her hand (player.js). */
function swordShape() {
  const shapes = new Shapes('metal');
  addSwordShapes(shapes);
  return shapes.finish();
}

function buildSword(variant, isNear) {
  const figure = new Figure(isNear);
  addSwordShapes(figure.shapes(figure.root, 'metal'));
  return figure.finish(0.25);
}

/** A glass case with a golden frame on a stone foot. The sword inside turns slowly. */
function buildSwordCase(variant, isNear) {
  const figure = new Figure(isNear);
  const gold = '#e0b02a';
  const stone = figure.clay({ cell: 0.07, melt: 0.03, feel: { ...FEELS.leather, repeats: 1.6,
    gloss: 0.06 }, shade: 0.5 });
  stone.block(figure.root, [0, 0.07, 0], [0.58, 0.08, 0.44], 0.03, '#8b8494');
  stone.block(figure.root, [0, 0.37, 0], [0.46, 0.27, 0.33], 0.04, '#9d95a6');
  stone.block(figure.root, [0, 0.69, 0], [0.56, 0.06, 0.42], 0.03, '#b0a7b8');
  stone.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.12, 0.35, color);
  });
  const frame = figure.shapes(figure.root, 'metal');
  for (const x of [-0.45, 0.45]) {
    for (const z of [-0.3, 0.3]) {
      frame.cylinder(0.02, 0.02, 1.36, gold, [x, 1.43, z], [0, 0, 0], 10);
      frame.ball(0.036, gold, [x, 2.13, z]);
      frame.ball(0.03, gold, [x, 0.77, z]);
    }
    frame.limb(0.018, [x, 2.12, -0.3], [x, 2.12, 0.3], gold);
  }
  for (const z of [-0.3, 0.3]) {
    frame.limb(0.018, [-0.45, 2.12, z], [0.45, 2.12, z], gold);
  }
  const sword = figure.bone('sword', [0, 0, 0]);
  moves(sword, 'wave', 'y', Math.PI, 0, 0.6);
  const shapes = figure.shapes(sword, 'metal');
  addSwordShapes(shapes);
  for (const shape of shapes.list) {
    shape.translate(0, 1.72, 0);
  }
  const group = figure.finish(0);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.34, 0.58), GLASS_MATERIAL);
  glass.position.set(0, 1.43, 0);
  glass.renderOrder = 2;
  group.add(glass);
  return group;
}

const GLASS_MATERIAL = new THREE.MeshPhongMaterial({ color: '#cfefff', transparent: true,
  opacity: 0.2, depthWrite: false, specular: WHITE, shininess: 90 });

/** A leg of meat with a white bone, about 40 cm long, for the T-Rex (trex.js). */
function meatShape() {
  const clay = new Clay({ cell: 0.022, melt: 0.04, shade: 0.3,
    feel: { ...FEELS.slime, repeats: 5, gloss: 0.45 } });
  clay.ball({ limb: 0, number: 0 }, [0, 0.115, 0.06], [0.1, 0.095, 0.15], '#a83a26');
  clay.limb({ limb: 0, number: 0 }, [0, 0.115, 0.0], [0, 0.11, -0.13], 0.075, 0.034, '#a83a26');
  clay.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.045, 0.5, color);
    color.lerp(new THREE.Color('#f0b8a0'), 0.7 * smoothstep(0.6, 0.85, normal.y)
      * smoothstep(0.35, 0.6, valueNoise(x * 30 + 9, z * 22 + 9, 4)));
  });
  const bone = new Shapes('horn');
  bone.limb(0.021, [0, 0.11, -0.1], [0, 0.11, -0.25], '#f4efe2');
  for (const side of [-1, 1]) {
    bone.ball(0.031, '#f4efe2', [side * 0.022, 0.112, -0.268]);
  }
  const meat = clay.finish(1);
  meat.deleteAttribute('skinIndex');
  meat.deleteAttribute('skinWeight');
  return joinShapes([meat, bone.finish()]);
}
