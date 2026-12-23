/*
 * What lives in the water: the octopus, the squid Tinti, the Sepia that carries a boat, corals
 * and water lilies. They are built like the monsters in monsters.js.
 */
'use strict';


// ----- Oktopus -----

/** A pink head like a dome, big black eyes and eight curly arms with suckers. */
function buildOctopus(variant, isNear) {
  const figure = new Figure(isNear);
  const pink = '#f48fd0';
  const body = figure.bone('body', [0, 0.3, 0]);
  const head = figure.bone('head', [0, 0.5, 0], body);
  moves(body, 'wave', 'z', 0.05, 0, 1.3);
  moves(head, 'pulse', 'y', 0.05, 0, 2);
  const clay = figure.clay({ cell: 0.075, melt: 0.16, feel: FEELS.slime, shade: 0.45 });
  clay.ball(head, [0, 0.92, -0.1], [0.62, 0.66, 0.66], pink);
  clay.ball(body, [0, 0.45, 0.02], [0.5, 0.32, 0.5], pink);
  for (const side of [-1, 1]) {
    clay.ball(head, [side * 0.24, 0.8, 0.42], [0.2, 0.2, 0.16], pink, { melt: 0.12 });
  }
  const suckers = [];
  for (let k = 0; k < 8; k += 1) {
    const angle = ((k + 0.5) / 8) * Math.PI * 2;
    const [outX, outZ] = [Math.sin(angle), Math.cos(angle)];
    // The arm as [out, up]: down, along, and its tip is rolled up
    const long = 1 + 0.12 * Math.sin(k * 2.6);
    const way = [[0.25, 0.4], [0.62, 0.08], [1.0, -0.02], [1.28, 0.14], [1.34, 0.36], [1.17, 0.44],
      [1.07, 0.33]].map(([out, up]) => [outX * out * long, up, outZ * out * long]);
    const base = figure.limb('arm', way[1], body);
    const middle = figure.bone('arm', way[2], base);
    const end = figure.bone('arm', way[3], middle);
    const phase = k * 0.8;
    // Up and down: one bone turns around x and one around z, together around the arm's side
    moves(base, 'wave', 'y', 0.18, phase, 1.6);
    moves(middle, 'wave', 'x', -0.35 * outZ, phase + 0.6, 1.9);
    moves(end, 'wave', 'z', 0.35 * outX, phase + 0.6, 1.9);
    clay.tube([body, base, middle, end, end, end], way, [0.22, 0.16, 0.115, 0.085, 0.062, 0.05,
      0.04], pink, { melt: 0.14 });
    suckers.push([way, [base, middle, end], outX, outZ]);
  }
  const deep = new THREE.Color('#c94f9f');
  const light = new THREE.Color('#ffd3ee');
  clay.paint((x, y, z, normal, color) => {
    const spots = valueNoise(x * 6 + 20, y * 6 + z * 5 + 20, 8);
    color.lerp(deep, 0.6 * smoothstep(0.62, 0.8, spots) * smoothstep(-0.2, 0.4, normal.y));
    color.lerp(light, 0.8 * smoothstep(-0.3, -0.8, normal.y));
  });
  if (isNear) {
    for (const [way, bones, outX, outZ] of suckers) {
      for (let part = 1; part < 4; part += 1) {
        const cups = figure.shapes(bones[part - 1], 'wet');
        for (let k = 0; k < 4; k += 1) {
          const t = k / 4;
          const radius = [0.16, 0.115, 0.085, 0.062];
          const [a, b] = [way[part], way[part + 1]];
          const thick = lerp(radius[part - 1], radius[part], t);
          for (const side of [-1, 1]) {
            const place = [lerp(a[0], b[0], t) + outZ * side * thick * 0.5,
              lerp(a[1], b[1], t) - thick * 0.84, lerp(a[2], b[2], t) - outX * side * thick * 0.5];
            cups.add(new THREE.SphereGeometry(thick * 0.26, 8, 5), '#ffe4f4', place, [0, 0, 0],
              [1, 0.5, 1]);
          }
        }
      }
    }
  }
  addEyes(figure, head, { middle: [0, 0.84, 0.47], apart: 0.235, size: 0.165, turn: 0.35,
    white: '#17141a', iris: null, lid: pink, open: 0.95, pupil: [1, 0.1], feel: 'slime' });
  const face = figure.shapes(head, 'wet');
  addMouth(face, (x, y) => clay.front(x, y, 3), { middle: [0, 0.6], width: 0.24, smile: 0.4,
    open: 0.3, teeth: 0 });
  return figure.finish(0);
}


// ----- Tinti -----

/** A pink squid with purple stripes and a purple mouth, white eyes and long arms with black and
    blue-green rings. */
function buildSquid(variant, isNear) {
  const figure = new Figure(isNear);
  const pink = '#f2489f';
  const body = figure.bone('body', [0, 0, 0]);
  const front = figure.bone('front', [0, 0, 0.25], body);
  moves(body, 'wave', 'y', 0.06, 0, 2.6);
  moves(front, 'wave', 'y', 0.05, 1, 2.6);
  const clay = figure.clay({ cell: 0.05, melt: 0.1, feel: FEELS.slime, shade: 0.4 });
  clay.tube([body, front], [[0, 0, -0.5], [0, 0.01, -0.1], [0, 0.02, 0.32], [0, 0, 0.66]],
    [0.27, 0.36, 0.36, 0.22], pink);
  const violet = '#5a2aa8';
  clay.ball(front, [0, -0.06, 0.8], [0.15, 0.13, 0.12], violet, { melt: 0.07 });
  clay.hollow([0, -0.07, 0.92], [0.1, 0.055, 0.06], '#2a0f50', { melt: 0.025 });
  const purple = new THREE.Color(violet);
  clay.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.12, 0.25, color);
    // Purple stripes along the body, longer at the sides
    const angle = Math.atan2(x, y + 0.02);
    const stripe = smoothstep(0.45, 0.8, Math.cos(angle * 5));
    const isLower = smoothstep(0.9, 1.6, Math.abs(angle));
    const reach = lerp(0.3, 0.62, isLower);
    color.lerp(purple, 0.9 * stripe * smoothstep(-0.6, -0.42, z)
      * smoothstep(reach, reach - 0.2, z));
  });
  const fins = figure.shapes(body, 'slime');
  for (const side of [-1, 1]) {
    // Soft fins along both sides
    fins.sheet(16, 6, '#ff86c4', {
      at: (u, v) => {
        const wide = 0.24 * Math.sin(Math.PI * u) ** 0.7 * ((v + 1) / 2);
        return [side * (0.33 + wide), 0.02 + 0.05 * Math.sin(u * 14) * (v + 1) / 2,
          -0.42 + 0.7 * u - 0.08 * (v + 1) / 2];
      },
      thick: () => 0.008,
      paint: (u, v, color) => {
        color.lerp(new THREE.Color('#ffc9e6'), 0.6 * (v + 1) / 2);
      },
    });
  }
  addEyes(figure, front, { middle: [0, 0.13, 0.56], apart: 0.235, size: 0.12, turn: 0.75,
    look: [-0.2, 0], iris: '#2f8fb8', lid: pink, open: 0.9, feel: 'slime' });

  const arms = figure.clay({ cell: 0.042, melt: 0.04, feel: FEELS.slime, shade: 0.2 });
  for (let k = 0; k < 8; k += 1) {
    const angle = ((k + 0.5) / 8) * Math.PI * 2;
    const [x, y] = [Math.sin(angle) * 0.19, Math.cos(angle) * 0.19];
    const long = k % 4 === 1 ? 1.35 : 1;
    const way = [0, 0.32, 0.66, 1.0, 1.3].map((back) => [x * (1 + 0.5 * back), y * (1 + 0.5 * back),
      -0.55 - back * long]);
    const base = figure.limb('arm', way[0], body);
    const middle = figure.bone('arm', way[1], base);
    const end = figure.bone('arm', way[2], middle);
    [base, middle, end].forEach((bone, part) => {
      moves(bone, 'wave', k % 2 === 0 ? 'x' : 'y', 0.14 + 0.1 * part, k * 1.1 - part * 1.2, 4);
    });
    arms.tube([base, middle, end, end], way, [0.085, 0.07, 0.055, 0.042, 0.022], BLACK);
  }
  const ring = new THREE.Color('#1f9aa0');
  arms.paint((x, y, z, normal, color) => {
    color.lerp(ring, smoothstep(-0.25, 0.25, Math.sin((z + 0.55) * 22)));
  });
  return figure.finish(0);
}


// ----- Sepia -----

/** A wooden boat like a half moon, with planks, benches, a mast and a red flag that waves. */
function addBoat(figure, boat) {
  const wood = figure.shapes(boat, 'wood');
  const long = 1.35;
  const planks = 6;
  wood.sheet(28, 24, '#8a5530', {
    at: (u, v) => {
      const along = 2 * u - 1;
      const wide = 0.62 * Math.sqrt(Math.max(0, 1 - along ** 4)) + 0.015;
      const deep = 0.56 * (1 - 0.75 * along ** 2);
      const edge = 0.16 + 0.42 * along ** 2;              // both ends point up
      return [Math.sin(v * 1.5) * wide, edge - deep * (Math.cos(v * 1.5) ** 0.75), along * long];
    },
    thick: () => 0.022,
    paint: (u, v, color) => {
      const row = (v + 1) * planks;
      const seam = smoothstep(0.12, 0.04, Math.abs(row - Math.round(row)));
      color.multiplyScalar(0.8 + 0.35 * hash(Math.floor(row), Math.floor(u * 4), 6));
      color.multiplyScalar(1 - 0.5 * seam);
    },
  });
  const rim = (side) => {
    const points = [];
    for (let k = 0; k <= 12; k += 1) {
      const along = lerp(-1, 1, k / 12);
      const wide = 0.62 * Math.sqrt(Math.max(0, 1 - along ** 4)) + 0.015;
      points.push([side * wide, 0.17 + 0.42 * along ** 2, along * long]);
    }
    return points;
  };
  wood.tube(rim(-1), 0.035, '#5a3418', 0.035);
  wood.tube(rim(1), 0.035, '#5a3418', 0.035);
  for (const z of [-0.6, 0.62]) {
    wood.softBox(1.02, 0.04, 0.2, 0.015, '#a87444', [0, 0.1, z]);
  }
  wood.softBox(0.62, 0.03, 1.15, 0.01, '#9a6438', [0, -0.24, 0]);
  for (const end of [-1, 1]) {
    // The posts at both ends, where the planks meet
    wood.tube([[0, 0.36, end * (long - 0.03)], [0, 0.52, end * long],
      [0, 0.72, end * (long + 0.04)]], 0.045, '#5a3418', 0.03);
  }
  wood.tube([[0, -0.3, 0.1], [0.01, 0.7, 0.1], [0, 1.72, 0.1]], 0.045, '#6a4020', 0.03);
  wood.feel = 'metal';
  wood.ball(0.05, '#ffd23a', [0, 1.76, 0.1]);
  // The flag bends along two bones
  const flag = figure.bone('flag', [0, 1.5, 0.1], boat);
  const flagEnd = figure.bone('flagEnd', [0.34, 1.5, 0.1], flag);
  moves(flag, 'wave', 'y', 0.22, 0, 3.2);
  moves(flagEnd, 'wave', 'y', 0.4, -1.2, 3.2);
  const cloth = figure.bentShapes([flag, flagEnd], (x) => x / 0.34, 'cloth');
  cloth.sheet(12, 6, '#e8262d', {
    at: (u, v) => [0.03 + 0.68 * u, 1.49 + v * 0.2 * (1 - u), 0.1 + 0.02 * Math.sin(u * 7)],
    thick: () => 0.005,
    paint: (u, v, color) => {
      color.multiplyScalar(0.85 + 0.2 * Math.sin(u * 7));
    },
  });
}

/** A round light blue animal with big eyes. Its arms reach up and carry the boat. */
function buildCuttlefish(variant, isNear) {
  const figure = new Figure(isNear);
  const blue = '#6fcdf5';
  const body = figure.bone('body', [0, -1.15, 0]);
  const boat = figure.bone('boat', [0, 0, 0]);
  moves(body, 'wave', 'z', 0.07, 0, 1.5);
  moves(boat, 'wave', 'x', 0.05, 0, 1.2);
  addBoat(figure, boat);
  const clay = figure.clay({ cell: 0.07, melt: 0.12, feel: FEELS.slime, shade: 0.4 });
  clay.ball(body, [0, -1.15, -0.05], [0.56, 0.5, 0.72], blue);
  clay.ball(body, [0, -1.1, 0.42], [0.42, 0.4, 0.3], blue);
  for (const side of [-1, 1]) {
    for (const z of [-0.5, 0.05, 0.5]) {
      // An arm up beside the boat; its tip holds the rim
      const arm = figure.limb('arm', [side * 0.35, -0.85, z], body);
      moves(arm, 'wave', 'z', 0.05, z * 2 + side, 1.5);
      clay.tube(arm, [[side * 0.33, -0.95, z * 0.8], [side * 0.68, -0.55, z],
        [side * 0.78, -0.02, z], [side * 0.68, 0.3, z], [side * 0.52, 0.27, z]],
      [0.13, 0.1, 0.08, 0.062, 0.045], blue, { melt: 0.1 });
    }
    for (const z of [-0.4, 0, 0.38]) {
      const fin = figure.limb('fin', [side * 0.35, -1.45, z], body);
      moves(fin, 'wave', 'x', 0.3, z * 3, 2.4);
      clay.tube(fin, [[side * 0.32, -1.45, z], [side * 0.48, -1.72, z - 0.1],
        [side * 0.55, -1.98, z - 0.28]], [0.12, 0.085, 0.03], '#58b8e6', { melt: 0.08 });
    }
  }
  const deep = new THREE.Color('#2f8fc8');
  const light = new THREE.Color('#d8f4ff');
  clay.paint((x, y, z, normal, color) => {
    // Stripes across its back like waves, and a light belly
    const wave = Math.sin(z * 15 + Math.sin(x * 7) * 1.2);
    color.lerp(deep, 0.6 * smoothstep(0.3, 0.8, wave) * smoothstep(-0.1, 0.3, normal.y)
      * smoothstep(0.35, 0.1, z) * smoothstep(-0.7, -0.9, y));
    color.lerp(light, 0.7 * smoothstep(-0.3, -0.8, normal.y));
  });
  addEyes(figure, body, { middle: [0, -1.0, 0.54], apart: 0.25, size: 0.16, turn: 0.55,
    iris: '#e8a21f', pupil: [0.95, 0.5], lid: blue, open: 0.9, feel: 'slime' });
  const face = figure.shapes(body, 'wet');
  addMouth(face, (x, y) => clay.front(x, y, 3), { middle: [0, -1.2], width: 0.26, smile: 0.4,
    open: 0.32, teeth: 0 });
  return figure.finish(0);
}


// ----- Koralle -----

/** Orange branches like fingers, with green and purple ovals, on the sea floor. */
function buildCoral(seed, isNear) {
  const figure = new Figure(isNear);
  const random = createRandom(seed);
  const orange = '#ea6a22';
  const coral = figure.bone('coral', [0, 0, 0]);
  const top = figure.bone('coralTop', [0, 1.1, 0], coral);
  moves(coral, 'wave', 'z', 0.02, seed, 0.8);
  moves(top, 'wave', 'z', 0.04, seed + 0.7, 0.8);
  const clay = figure.clay({ cell: 0.075, melt: 0.14, bend: 0.5, feel: { ...FEELS.leather,
    repeats: 2.2 }, shade: 0.5 });
  clay.ball(coral, [0, -0.04, 0], [0.85, 0.2, 0.8], '#c9501a', { melt: 0.3 });
  const spots = figure.shapes(coral, 'smooth');
  const topSpots = figure.shapes(top, 'smooth');
  const addSpot = (place, angle, size, number) => {
    const list = place[1] > 1.1 ? topSpots : spots;
    const color = number % 2 === 0 ? '#5a35b5' : '#2a9a48';
    list.ball(size, color, place, [1, 1.35, 0.4], [0, angle, 0]);
  };
  const branches = 7;
  for (let k = 0; k < branches; k += 1) {
    const angle = (k / branches) * Math.PI * 2 + random() * 0.6;
    const height = 1.3 + random() * 1.4;
    const lean = 0.35 + random() * 0.45;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    const way = [[x * 0.3, 0.05, z * 0.3], [x * (0.25 + 0.5 * lean), height * 0.35,
      z * (0.25 + 0.5 * lean)], [x * (0.2 + lean), height * 0.7, z * (0.2 + lean)],
    [x * (0.2 + (1.1 + 0.2 * random()) * lean), height, z * (0.2 + 1.15 * lean)]];
    clay.tube([coral, coral, top], way, [0.19, 0.15, 0.13, 0.115], orange, { joint: 0.6 });
    // A short finger at its side
    const turn = angle + (random() < 0.5 ? 1.2 : -1.2);
    const from = way[1 + (k % 2)];
    const bone = from[1] > 1.1 ? top : coral;
    const end = [from[0] + Math.sin(turn) * 0.4, from[1] + 0.4 + 0.2 * random(),
      from[2] + Math.cos(turn) * 0.4];
    clay.tube(bone, [from, [lerp(from[0], end[0], 0.65), lerp(from[1], end[1], 0.3),
      lerp(from[2], end[2], 0.65)], end], [0.11, 0.105, 0.095], orange, { melt: 0.1 });
    addSpot([end[0] + Math.sin(turn) * 0.085, end[1], end[2] + Math.cos(turn) * 0.085], turn,
      0.05, k);
    for (let spot = 0; spot < 5; spot += 1) {
      const t = 0.25 + spot * 0.17;
      const part = Math.min(2, Math.floor(t * 3));
      const share = t * 3 - part;
      const middle = way[part].map((value, axis) => lerp(value, way[part + 1][axis], share));
      const around = random() * Math.PI * 2;
      const wide = lerp(0.19, 0.12, t);
      addSpot([middle[0] + Math.sin(around) * wide * 0.92, middle[1],
        middle[2] + Math.cos(around) * wide * 0.92], around, 0.06, k + spot);
    }
  }
  const light = new THREE.Color('#ffb06a');
  clay.paint((x, y, z, normal, color) => {
    speckle(x, y, z, 0.16, 0.3, color);
    color.lerp(light, 0.5 * smoothstep(0.75, 1, normal.y) * smoothstep(0.5, 1.2, y));
  });
  return figure.finish(0);
}


// ----- Seerose -----

/** A green leaf with a notch on the water, and on it a pink flower with dark red petals inside,
    yellow curls and purple stems below. */
function buildWaterLily(variant, isNear) {
  const figure = new Figure(isNear);
  const lily = figure.bone('lily', [0, 0, 0]);
  const flower = figure.bone('flower', [0, 0.06, 0], lily);
  moves(lily, 'wave', 'z', 0.03, 0, 0.9);
  moves(flower, 'wave', 'x', 0.05, 1, 1.1);
  const pad = figure.shapes(lily, 'skin');
  pad.feel = { ...FEELS.leather, gloss: 0.5 };
  const light = new THREE.Color('#9fdc7a');
  pad.sheet(12, 48, '#3f9f45', {
    at: (u, v) => {
      const angle = v * (Math.PI - 0.2 * (0.2 + u));
      const reach = u * (0.82 + 0.025 * Math.sin(angle * 9));
      const lift = 0.03 + 0.075 * smoothstep(0.82, 1, u) + 0.012 * Math.sin(angle * 7) * u;
      return [Math.sin(angle) * reach, lift, -Math.cos(angle) * -reach];
    },
    thick: () => 0.012,
    paint: (u, v, color, isFront) => {
      const row = v * 8;
      const vein = smoothstep(0.2, 0.05, Math.abs(row - Math.round(row)))
        * smoothstep(0.05, 0.2, u);
      color.lerp(light, 0.5 * vein);
      color.lerp(new THREE.Color('#8a3a5a'), smoothstep(0.93, 1, u) * 0.6);
      color.multiplyScalar(isFront ? 1 : 0.75);
    },
  });
  // Rings of pointed petals that open like a bowl: [count, tilt outward, length, color]
  const petals = figure.shapes(flower, 'skin');
  petals.feel = { ...FEELS.smooth, gloss: 0.2 };
  const rings = [[9, 1.12, 0.62, '#ff5fb0', 0], [8, 0.78, 0.6, '#f73f9c', 0.5],
    [7, 0.46, 0.54, '#e02a78', 0.2], [5, 0.24, 0.42, '#a3123f', 0.6]];
  for (const [count, tilt, long, color, shift] of rings) {
    for (let k = 0; k < count; k += 1) {
      const angle = ((k + shift) / count) * Math.PI * 2;
      const [outX, outZ] = [Math.sin(angle), Math.cos(angle)];
      petals.sheet(9, 6, color, {
        at: (u, v) => {
          const lean = tilt * (0.55 + 0.45 * u);
          const wide = 0.115 * v * Math.sin(Math.PI * (0.12 + 0.88 * u ** 0.85)) ** 0.8;
          const cup = 1.9 * wide * wide;
          const out = 0.04 + Math.sin(lean) * long * u - cup * Math.cos(lean) * 1.4;
          const up = Math.cos(lean) * long * u + cup * Math.sin(lean) * 1.4;
          return [outX * out + outZ * wide, 0.07 + up, outZ * out - outX * wide];
        },
        thick: (u, v) => 0.005 * (1 - 0.6 * Math.abs(v)),
        paint: (u, v, mixed) => {
          mixed.lerp(new THREE.Color('#ffd9ee'),
            0.45 * smoothstep(0.25, 0, u) + 0.12 * Math.abs(v));
          mixed.multiplyScalar(0.85 + 0.2 * u);
        },
      });
    }
  }
  const stamens = figure.shapes(flower, 'smooth');
  for (let k = 0; k < 9; k += 1) {
    const angle = (k / 9) * Math.PI * 2;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    const high = 0.5 + 0.16 * hash(k, 2, 9);
    stamens.tube([[x * 0.03, 0.12, z * 0.03], [x * 0.08, high * 0.8, z * 0.08],
      [x * 0.13, high, z * 0.13], [x * 0.19, high - 0.02, z * 0.19],
      [x * 0.17, high - 0.08, z * 0.17]], 0.011, '#ffd42e', 0.012);
    stamens.ball(0.022, '#ffb81f', [x * 0.165, high - 0.085, z * 0.165]);
  }
  const stems = figure.shapes(lily, 'skin');
  for (let k = 0; k < 4; k += 1) {
    const angle = (k / 4) * Math.PI * 2 + 0.5;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    stems.tube([[x * 0.08, 0.02, z * 0.08], [x * 0.35, -0.9, z * 0.35], [x * 0.5, -2.3, z * 0.5]],
      0.038, '#6a3fc0', 0.03);
  }
  return figure.finish(0);
}
