/*
 * Modelling clay: bodies without seams. A body is pressed together from lumps: balls, limbs and
 * bent tubes, which melt into each other like clay. For every point in space, the clay knows how
 * far away its surface is: positive outside, negative inside. The skin is a net of small squares
 * laid along the places where this distance is zero. Every point of the skin gets its color, a
 * little shadow in folds and corners, and the bones that move it.
 *
 * All places are in meters in the space of the whole figure: it looks to +z and stands at y = 0.
 */
'use strict';

const FAR_AWAY = 1e6;
const BLOCK = 4;              // the space is searched in blocks of so many points along each side

/** The smaller one of two distances. If they are almost the same, a bit less: so two lumps melt
    into each other with a soft crease. softness: how wide the crease is, in meters. */
function melted(a, b, softness) {
  const overlap = Math.max(softness - Math.abs(a - b), 0);
  return Math.min(a, b) - (overlap * overlap) / (4 * softness);
}


// ----- The forms of the lumps -----

/** A ball, stretched to size [x, y, z] (half its width, height and length) and turned. */
class BallForm {
  constructor(place, size, turn) {
    [this.x, this.y, this.z] = place;
    [this.wide, this.high, this.long] = size;
    this.least = Math.min(...size);
    this.most = Math.max(...size);
    this.back = null;                                   // the turn back into its own directions
    if (turn !== undefined) {
      this.back = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).transpose()
        .elements;
    }
  }

  /** How far a point is away from the middle, along its own turned directions. */
  ownDirections(x, y, z) {
    const dx = x - this.x;
    const dy = y - this.y;
    const dz = z - this.z;
    if (this.back === null) {
      return [dx, dy, dz];
    }
    const m = this.back;
    return [m[0] * dx + m[4] * dy + m[8] * dz, m[1] * dx + m[5] * dy + m[9] * dz,
      m[2] * dx + m[6] * dy + m[10] * dz];
  }

  distance(x, y, z) {
    let [dx, dy, dz] = this.ownDirections(x, y, z);
    dx /= this.wide;
    dy /= this.high;
    dz /= this.long;
    const share = Math.sqrt(dx * dx + dy * dy + dz * dz);          // 1 on the surface
    if (share < 1e-6) {
      return -this.least;
    }
    dx /= this.wide;
    dy /= this.high;
    dz /= this.long;
    const steepness = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return Math.max((share * (share - 1)) / steepness, -this.least);
  }

  /** A ball has only one part, see TubeForm. */
  nearPart() {
    return this;
  }

  /** The box around it: [lowest corner, highest corner]. */
  box() {
    const reach = this.back === null ? [this.wide, this.high, this.long]
      : [this.most, this.most, this.most];
    return [[this.x - reach[0], this.y - reach[1], this.z - reach[2]],
      [this.x + reach[0], this.y + reach[1], this.z + reach[2]]];
  }
}

/** A block with round edges: size is half its width, height and length, round the radius of its
    edges. */
class BlockForm {
  constructor(place, size, round, turn) {
    this.ball = new BallForm(place, size, turn);            // knows its place and its turn
    this.round = Math.min(round, ...size);
    this.core = size.map((half) => half - this.round);
  }

  distance(x, y, z) {
    const [dx, dy, dz] = this.ball.ownDirections(x, y, z);
    const outX = Math.abs(dx) - this.core[0];
    const outY = Math.abs(dy) - this.core[1];
    const outZ = Math.abs(dz) - this.core[2];
    const outside = Math.hypot(Math.max(outX, 0), Math.max(outY, 0), Math.max(outZ, 0));
    return outside + Math.min(Math.max(outX, outY, outZ), 0) - this.round;
  }

  nearPart() {
    return this;
  }

  box() {
    const reach = this.ball.back === null ? [this.ball.wide, this.ball.high, this.ball.long]
      : new Array(3).fill(Math.hypot(this.ball.wide, this.ball.high, this.ball.long));
    const { x, y, z } = this.ball;
    return [[x - reach[0], y - reach[1], z - reach[2]], [x + reach[0], y + reach[1], z + reach[2]]];
  }
}

/** A tube through some points with a radius at each of them. After distance(), the field along
    tells where the nearest place of the tube is: 0 at its first point, 1 at the second one. */
class TubeForm {
  constructor(points, radii) {
    this.along = 0;
    this.pieces = [];
    const steps = points.length === 2 ? 1 : 5;          // so many straight pieces per bend
    const curve = points.length === 2 ? null : new THREE.CatmullRomCurve3(
      points.map((point) => new THREE.Vector3(...point)), false, 'catmullrom', 0.5);
    const count = points.length - 1;
    const placeAt = (along) => {
      if (curve === null) {
        return points[along];
      }
      return curve.getPoint(along / count).toArray();
    };
    const radiusAt = (along) => {
      const k = Math.min(Math.floor(along), count - 1);
      const t = along - k;
      return lerp(radii[k], radii[k + 1], t * t * (3 - 2 * t) * 0.5 + t * 0.5);
    };
    for (let piece = 0; piece < count * steps; piece += 1) {
      const from = piece / steps;
      const to = (piece + 1) / steps;
      this.addPiece(placeAt(from), placeAt(to), radiusAt(from), radiusAt(to), from, to);
    }
  }

  addPiece(a, b, startRadius, endRadius, from, to) {
    const x = b[0] - a[0];
    const y = b[1] - a[1];
    const z = b[2] - a[2];
    const square = Math.max(1e-10, x * x + y * y + z * z);
    // One end must not hide completely inside the other one
    const most = 0.95 * Math.sqrt(square);
    const start = Math.max(startRadius, endRadius - most);
    const end = Math.max(endRadius, startRadius - most);
    const narrower = start - end;
    this.pieces.push({ ax: a[0], ay: a[1], az: a[2], x, y, z, square, start, end, narrower,
      slope: square - narrower * narrower, from, to });
  }

  /** The same tube with only those pieces that can matter within reach of a point: the clay is
      asked for many distances near each other, and this makes it much faster. Pieces farther
      away than limit never matter. */
  nearPart(px, py, pz, reach, limit) {
    const distances = this.pieces.map((piece) => this.distanceTo(piece, px, py, pz));
    const nearest = Math.min(...distances);
    const farthest = Math.max(nearest, Math.min(nearest + reach * 2.1, limit));
    const part = Object.create(TubeForm.prototype);
    part.along = 0;
    part.pieces = this.pieces.filter((piece, k) => distances[k] <= farthest);
    return part;
  }

  /** How far a point is from the surface of one straight piece, a cone with round ends. */
  distanceTo(piece, px, py, pz) {
    const { x, y, z, square, narrower, slope } = piece;
    const dx = px - piece.ax;
    const dy = py - piece.ay;
    const dz = pz - piece.az;
    const go = dx * x + dy * y + dz * z;
    const rest = go - square;
    const sx = dx * square - x * go;
    const sy = dy * square - y * go;
    const sz = dz * square - z * go;
    const side = sx * sx + sy * sy + sz * sz;
    const tilt = (narrower < 0 ? -narrower : narrower) * narrower * side;
    if (rest * (rest < 0 ? -rest : rest) * slope * square > tilt) {
      return Math.sqrt(side + rest * rest * square) / square - piece.end;       // its round end
    }
    if (go * (go < 0 ? -go : go) * slope * square < tilt) {
      return Math.sqrt(side + go * go * square) / square - piece.start;         // round start
    }
    return (Math.sqrt((side * slope) / square) + go * narrower) / square - piece.start;
  }

  distance(px, py, pz) {
    let nearest = FAR_AWAY;
    let best = null;
    for (const piece of this.pieces) {
      const distance = this.distanceTo(piece, px, py, pz);
      if (distance < nearest) {
        nearest = distance;
        best = piece;
      }
    }
    const go = (px - best.ax) * best.x + (py - best.ay) * best.y + (pz - best.az) * best.z;
    this.along = lerp(best.from, best.to, clamp(go / best.square, 0, 1));
    return nearest;
  }

  box() {
    const low = [FAR_AWAY, FAR_AWAY, FAR_AWAY];
    const high = [-FAR_AWAY, -FAR_AWAY, -FAR_AWAY];
    for (const piece of this.pieces) {
      const ends = [[piece.ax, piece.ay, piece.az, piece.start],
        [piece.ax + piece.x, piece.ay + piece.y, piece.az + piece.z, piece.end]];
      for (const [x, y, z, radius] of ends) {
        [x, y, z].forEach((value, axis) => {
          low[axis] = Math.min(low[axis], value - radius);
          high[axis] = Math.max(high[axis], value + radius);
        });
      }
    }
    return [low, high];
  }
}


// ----- Clay -----

/** Which joint of a row of bones is the nearest one, for a place along the row (0 at the first
    bone, 1 at the second one), and how much the bone behind it moves this place, from 0 to 1.
    width: how far the soft skin around a joint reaches. */
function nearestJoint(along, boneCount, width) {
  const place = clamp(along, 0, boneCount);
  const joint = clamp(Math.round(place), 1, boneCount - 1);
  return [joint, smoothstep(-width, width, place - joint)];
}

/** What the clay is like at a point while the lumps are pressed on one after the other: how far
    away the surface is, its color and how much each bone moves it. */
class ClayMix {
  constructor(boneCount) {
    this.value = FAR_AWAY;
    this.color = new THREE.Color();
    this.bones = new Float32Array(boneCount);
  }

  copy(other) {
    this.value = other.value;
    this.color.copy(other.color);
    this.bones.set(other.bones);
  }

  /** Presses on the next lump. edge: how wide its color runs into the others, bend: how wide
      the skin between two bones is. */
  add(lump, x, y, z, edge, bend) {
    const distance = lump.form.distance(x, y, z);
    if (lump.isStain) {
      this.color.lerp(lump.color, smoothstep(lump.edge ?? edge, -(lump.edge ?? edge), distance));
      return;
    }
    if (lump.isHollow) {
      if (lump.color !== null) {
        this.color.lerp(lump.color, smoothstep(-edge, edge, -distance - this.value));
      }
      this.value = -melted(-this.value, distance, lump.melt);
      return;
    }
    this.color.lerp(lump.color, smoothstep(-edge, edge, this.value - distance));
    const pull = smoothstep(-bend, bend, this.value - distance);
    if (pull > 0) {
      for (let k = 0; k < this.bones.length; k += 1) {
        this.bones[k] *= 1 - pull;
      }
      this.addBones(lump, pull);
    }
    this.value = melted(this.value, distance, lump.melt);
  }

  /** The bones of a lump. A tube can have one for each of its parts: near a joint, both bones
      move the skin. */
  addBones(lump, pull) {
    if (lump.bones.length === 1) {
      this.bones[lump.bones[0].number] += pull;
      return;
    }
    const [joint, next] = nearestJoint(lump.form.along, lump.bones.length, lump.joint);
    this.bones[lump.bones[joint - 1].number] += pull * (1 - next);
    this.bones[lump.bones[joint].number] += pull * next;
  }
}

/** Clay for one piece of a figure: a body, a shirt, hair. The lumps are pressed on in the order
    in which they are added. Lumps of a limb (see Figure.bone() in figures.js) melt into the body,
    but not into other limbs: so two legs side by side stay two legs. */
class Clay {
  /** cell: how fine the skin is, in meters. melt: how softly the lumps melt into each other.
      edge: how softly their colors do. bend: how wide the soft skin at a joint is. feel: how the
      surface feels, see skin.js. shade: how dark folds are, from 0 to 1. thinnest: no lump is
      thinner than this. */
  constructor({ cell, melt = cell * 2, edge = cell * 0.7, bend = melt, feel = 'skin',
    shade = 0.6, foldSize = cell * 2, thinnest = 0 }) {
    Object.assign(this, { cell, melt, edge, bend, feel, shade, foldSize, thinnest });
    this.lumps = [];
    this.painters = [];
  }

  addLump(form, bones, color, options = {}) {
    const lump = {
      form, color: color === null ? null : new THREE.Color(color), melt: this.melt, joint: 0.35,
      isHollow: false, isStain: false, ...options, bones,
      limb: options.limb ?? (bones.length > 0 ? bones[0].limb : 0),
    };
    lump.melt = Math.max(lump.melt, 1e-5);
    this.lumps.push(lump);
    return this;
  }

  /** A ball around place. size: its radius, or half its width, height and length. */
  ball(bone, place, size, color, options = {}) {
    const sizes = (typeof size === 'number' ? [size, size, size] : size)
      .map((value) => Math.max(value, this.thinnest));
    return this.addLump(new BallForm(place, sizes, options.turn), [bone], color, options);
  }

  /** A block with round edges. size: half its width, height and length. */
  block(bone, place, size, round, color, options = {}) {
    const sizes = size.map((value) => Math.max(value, this.thinnest));
    return this.addLump(new BlockForm(place, sizes, round, options.turn), [bone], color, options);
  }

  /** A limb from one point to another one, with a radius at both ends. */
  limb(bone, from, to, startRadius, endRadius, color, options) {
    return this.tube(bone, [from, to], [startRadius, endRadius], color, options);
  }

  /** A bent tube through some points with a radius at each. bones: one bone, or one for each
      part between two points. */
  tube(bones, points, radii, color, options) {
    const list = Array.isArray(bones) ? bones : [bones];
    const thick = radii.map((radius) => Math.max(radius, this.thinnest));
    return this.addLump(new TubeForm(points, thick), list, color, options);
  }

  /** Cuts a hollow in the shape of a ball, for a mouth or the sockets of the eyes. */
  hollow(place, size, color = null, options = {}) {
    const sizes = typeof size === 'number' ? [size, size, size] : size;
    return this.addLump(new BallForm(place, sizes, options.turn), [], color,
      { ...options, isHollow: true });
  }

  /** Cuts a groove along some points. */
  groove(points, radius, color = null, options = {}) {
    return this.addLump(new TubeForm(points, points.map(() => radius)), [], color,
      { ...options, isHollow: true });
  }

  /** Colors the skin inside a ball without changing its shape: for cheeks, spots and bellies.
      options.edge: how softly the color ends. */
  stain(place, size, color, options = {}) {
    const sizes = typeof size === 'number' ? [size, size, size] : size;
    return this.addLump(new BallForm(place, sizes, options.turn), [], color,
      { ...options, isStain: true });
  }

  /** Colors the skin with a function (x, y, z, normal, color) that changes the color. */
  paint(painter) {
    this.painters.push(painter);
    return this;
  }

  /** Covers the skin with layers of fur or fire instead of a smooth surface, see FUR_MATERIAL in
      skin.js. count: how many layers. length: of the hairs, in meters, or a function (x, y, z)
      that returns it. comb: where the tips bend, [x, y, z] times the length. */
  layers(settings) {
    this.layered = settings;
    return this;
  }

  /** How far a point is from the surface of these lumps: positive outside, negative inside. */
  distance(x, y, z, lumps = this.lumps) {
    let body = FAR_AWAY;
    let best = FAR_AWAY;
    let value = FAR_AWAY;
    let limb = 0;
    for (const lump of lumps) {
      if (lump.limb !== limb) {
        if (limb === 0) {
          body = value;
        }
        best = Math.min(best, value);
        value = body;
        limb = lump.limb;
      }
      if (lump.isStain) {
        continue;
      }
      const distance = lump.form.distance(x, y, z);
      value = lump.isHollow ? -melted(-value, distance, lump.melt)
        : melted(value, distance, lump.melt);
    }
    return Math.min(best, value);
  }

  /** Where the front of the clay is at x and y, seen from the front: its z. For eyes, mouths and
      other things that lie on the skin. from: where to begin to look, in front of it. */
  front(x, y, from = 20) {
    this.lumps.sort((a, b) => a.limb - b.limb);
    let z = from;
    for (let step = 0; step < 90; step += 1) {
      const distance = this.distance(x, y, z);
      if (distance < 0.0005 || z < -from) {
        break;
      }
      z -= Math.max(distance * 0.8, 0.0004);
    }
    return z;
  }

  /** The color and the bones at a point of the skin, written into result. */
  describe(x, y, z, lumps, result, body, current) {
    current.value = FAR_AWAY;
    current.bones.fill(0);
    result.value = FAR_AWAY;
    let limb = 0;
    const keepNearest = () => {
      if (current.value < result.value) {
        result.copy(current);
      }
    };
    for (const lump of lumps) {
      if (lump.limb !== limb) {
        if (limb === 0) {
          body.copy(current);
        }
        keepNearest();
        current.copy(body);
        limb = lump.limb;
      }
      current.add(lump, x, y, z, this.edge, this.bend);
    }
    keepNearest();
  }

  /** The box around all lumps, with some room. */
  measure() {
    const low = [FAR_AWAY, FAR_AWAY, FAR_AWAY];
    const high = [-FAR_AWAY, -FAR_AWAY, -FAR_AWAY];
    for (const lump of this.lumps) {
      if (lump.isHollow || lump.isStain) {
        continue;
      }
      const [from, to] = lump.form.box();
      for (let axis = 0; axis < 3; axis += 1) {
        low[axis] = Math.min(low[axis], from[axis]);
        high[axis] = Math.max(high[axis], to[axis]);
      }
    }
    const room = this.cell * 2.5 + this.melt * 0.3;
    return [low.map((value) => value - room), high.map((value) => value + room)];
  }

  /** The skin of the clay as a geometry of Three.js. boneCount: how many bones the figure has.
      The lumps of the body come first, then the limbs one after the other. */
  finish(boneCount) {
    this.lumps.sort((a, b) => a.limb - b.limb);
    const net = layNet(this);
    const skin = dressNet(this, net, boneCount);
    return this.layered === undefined ? skin : growLayers(skin, this.layered);
  }
}


// ----- The net along the surface -----

/** Measures the distance at the points of a grid, but only near the surface, and lays a net of
    squares along it. Returns { places, near, corners }: the points of the net, for each point
    its block with the lumps near it, and three points for every triangle. */
function layNet(clay) {
  const { cell } = clay;
  const [low, high] = clay.measure();
  const size = low.map((value, axis) => Math.ceil((high[axis] - value) / cell) + 1);
  const [columns, rows, layers] = size;
  const values = new Float32Array(columns * rows * layers);
  const numberOf = (i, j, k) => i + columns * (j + rows * k);
  const blocks = measureBlocks(clay, low, size, values);

  // One point of the net in every cell through which the surface goes: the middle of the places
  // where the edges of the cell cross it
  const pointOf = new Int32Array(values.length).fill(-1);
  const places = [];
  const near = [];
  const cells = [];
  const corner = new Float32Array(8);
  for (const block of blocks) {
    for (let k = block.k; k < Math.min(block.k + BLOCK, layers - 1); k += 1) {
      for (let j = block.j; j < Math.min(block.j + BLOCK, rows - 1); j += 1) {
        for (let i = block.i; i < Math.min(block.i + BLOCK, columns - 1); i += 1) {
          let inside = 0;
          for (let c = 0; c < 8; c += 1) {
            corner[c] = values[numberOf(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
            if (corner[c] < 0) {
              inside += 1;
            }
          }
          if (inside === 0 || inside === 8) {
            continue;
          }
          const [x, y, z] = middleOfCrossings(corner);
          pointOf[numberOf(i, j, k)] = places.length / 3;
          places.push(low[0] + (i + x) * cell, low[1] + (j + y) * cell, low[2] + (k + z) * cell);
          near.push(block);
          cells.push(i, j, k);
        }
      }
    }
  }
  const corners = joinCells(values, pointOf, cells, places, [columns, rows]);
  return { places: new Float32Array(places), near, corners };
}

/** The lumps that matter within reach of a point, of the tubes only the near pieces. */
function lumpsNear(lumps, x, y, z, reach, softest) {
  const list = [];
  for (const lump of lumps) {
    if (lump.form.distance(x, y, z) < reach + softest) {
      list.push({ ...lump, form: lump.form.nearPart(x, y, z, reach, reach + softest) });
    }
  }
  return list;
}

/** So far around the middle of a cube of points its surface can be. Stretched balls do not know
    their distance exactly, so this is a bit more than needed. */
const reachOf = (pointsAlong, cell) => 1.35 * cell
  * ((Math.sqrt(3) / 2) * (pointsAlong - 1) + 1);

/** Measures all blocks of the grid that the surface can go through. In the others every point
    only gets a large number with the right sign. Returns the blocks, each with the lumps near
    it (lumps) and in a wider circle around it (around), for the shadows in folds. */
function measureBlocks(clay, low, size, values) {
  const { cell } = clay;
  const softest = Math.max(clay.edge, clay.bend, ...clay.lumps.map((lump) =>
    Math.max(lump.melt, lump.edge ?? 0)));
  const foldReach = clay.foldSize * FOLD_REACH;
  const blocks = [];
  // First large cubes: most of them are far away from the surface and need no closer look
  const large = BLOCK * 3;
  const largeReach = reachOf(large, cell);
  forCubes([0, 0, 0], size, large, (start, end) => {
    const [x, y, z] = start.map((point, axis) => low[axis] + (point + (large - 1) / 2) * cell);
    const middle = clay.distance(x, y, z);
    if (Math.abs(middle) > largeReach) {
      fillCube(values, size, start, end, middle);
      return;
    }
    const lumps = lumpsNear(clay.lumps, x, y, z, largeReach + foldReach, softest);
    forCubes(start, end, BLOCK, (from, to) => measureBlock(clay, low, size, values, from, to, lumps,
      softest, blocks));
  });
  return blocks;
}

/** One block of the grid, see measureBlocks(). lumps: those that can matter here. */
function measureBlock(clay, low, size, values, from, to, lumps, softest, blocks) {
  const { cell } = clay;
  const reach = reachOf(BLOCK, cell);
  const [x, y, z] = from.map((point, axis) => low[axis] + (point + (BLOCK - 1) / 2) * cell);
  const middle = clay.distance(x, y, z, lumps);
  if (Math.abs(middle) >= reach) {
    fillCube(values, size, from, to, middle);
    return;
  }
  const around = lumpsNear(lumps, x, y, z, reach + clay.foldSize * FOLD_REACH, softest);
  const nearLumps = lumpsNear(around, x, y, z, reach, softest);
  const [i, j, k] = from;
  blocks.push({ i, j, k, lumps: nearLumps, around });
  for (let c = k; c < to[2]; c += 1) {
    for (let b = j; b < to[1]; b += 1) {
      for (let a = i; a < to[0]; a += 1) {
        values[a + size[0] * (b + size[1] * c)] = clay.distance(low[0] + a * cell,
          low[1] + b * cell, low[2] + c * cell, nearLumps);
      }
    }
  }
}

/** Divides a part of the grid, from start to end, into cubes with so many points along each
    side, and calls visit(from, to) for each. */
function forCubes(start, end, along, visit) {
  for (let k = start[2]; k < end[2]; k += along) {
    for (let j = start[1]; j < end[1]; j += along) {
      for (let i = start[0]; i < end[0]; i += along) {
        visit([i, j, k], [Math.min(i + along, end[0]), Math.min(j + along, end[1]),
          Math.min(k + along, end[2])]);
      }
    }
  }
}

/** Gives all points of a cube the same value. */
function fillCube(values, [columns, rows], from, to, value) {
  for (let c = from[2]; c < to[2]; c += 1) {
    for (let b = from[1]; b < to[1]; b += 1) {
      const line = columns * (b + rows * c);
      values.fill(value, line + from[0], line + to[0]);
    }
  }
}

/** The twelve edges of a cell between its corners, and the direction of each edge. */
const CELL_EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5],
  [2, 6], [3, 7]];

/** The middle of the places where the edges of a cell cross the surface, from 0 to 1. */
function middleOfCrossings(corner) {
  let x = 0;
  let y = 0;
  let z = 0;
  let count = 0;
  for (const [a, b] of CELL_EDGES) {
    if ((corner[a] < 0) !== (corner[b] < 0)) {
      const part = corner[a] / (corner[a] - corner[b]);
      x += lerp(a & 1, b & 1, part);
      y += lerp((a >> 1) & 1, (b >> 1) & 1, part);
      z += lerp(a >> 2, b >> 2, part);
      count += 1;
    }
  }
  return [x / count, y / count, z / count];
}

/** Four cells share an edge of the grid. If the edge crosses the surface, their four points make
    a square of the net: two triangles, divided along the shorter way. */
function joinCells(values, pointOf, cells, places, [columns, rows]) {
  const steps = [1, columns, columns * rows];
  const corners = [];
  const farApart = (a, b) => (places[a * 3] - places[b * 3]) ** 2
    + (places[a * 3 + 1] - places[b * 3 + 1]) ** 2 + (places[a * 3 + 2] - places[b * 3 + 2]) ** 2;
  for (let n = 0; n < cells.length; n += 3) {
    const cell = cells[n] + columns * (cells[n + 1] + rows * cells[n + 2]);
    const isInside = values[cell] < 0;
    for (let axis = 0; axis < 3; axis += 1) {
      if (isInside === values[cell + steps[axis]] < 0) {
        continue;
      }
      const u = steps[(axis + 1) % 3];
      const v = steps[(axis + 2) % 3];
      const square = [pointOf[cell], pointOf[cell - u], pointOf[cell - u - v], pointOf[cell - v]];
      if (square.includes(-1)) {
        continue;
      }
      if (!isInside) {
        square.reverse();
      }
      const [a, b, c, d] = square;
      if (farApart(a, c) < farApart(b, d)) {
        corners.push(a, b, c, a, c, d);
      } else {
        corners.push(b, c, d, b, d, a);
      }
    }
  }
  return corners;
}


// ----- The skin on the net -----

/** The four directions in which the slope of the distance is measured. */
const SLOPE_WAYS = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]];

/** Writes the direction out of the surface at a point into out, and returns how far one has to
    go in this direction to leave the clay, or back to reach it (then it is less than zero). */
function wayOut(clay, x, y, z, lumps, step, out) {
  out.set(0, 0, 0);
  let sum = 0;
  for (const [a, b, c] of SLOPE_WAYS) {
    const distance = clay.distance(x + a * step, y + b * step, z + c * step, lumps);
    sum += distance;
    out.x += a * distance;
    out.y += b * distance;
    out.z += c * distance;
  }
  const length = out.length();
  out.divideScalar(Math.max(length, 1e-12));
  const steepness = length / (4 * step);
  return -sum / 4 / Math.max(steepness, 0.3);
}

/** So many times the size of a fold away, the clay is asked for shadows. */
const FOLD_REACH = 4.5;

/** How much light reaches a point of the skin: less in folds and corners, where the clay is near
    also outside of the surface. */
function lightInFolds(clay, x, y, z, out, lumps) {
  let dark = 0;
  for (const [steps, weight] of [[1, 0.5], [2.2, 0.3], [FOLD_REACH, 0.2]]) {
    const reach = steps * clay.foldSize;
    const free = clay.distance(x + out.x * reach, y + out.y * reach, z + out.z * reach, lumps);
    dark += weight * clamp(1 - free / reach, 0, 1);
  }
  return 1 - clay.shade * dark;
}

/** Every point of the net moves exactly onto the surface and gets its direction, its color, its
    feel and its bones. */
function dressNet(clay, { places, near, corners }, boneCount) {
  const count = near.length;
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const boneNumbers = new Uint16Array(count * 4);
  const weights = new Float32Array(count * 4);
  const out = new THREE.Vector3();
  const mix = new ClayMix(boneCount);
  const body = new ClayMix(boneCount);
  const current = new ClayMix(boneCount);
  for (let i = 0; i < count; i += 1) {
    const at = i * 3;
    const { lumps, around } = near[i];
    // Two steps are enough, the second one is tiny
    for (let step = 0; step < 2; step += 1) {
      const way = wayOut(clay, places[at], places[at + 1], places[at + 2], lumps, clay.cell * 0.12,
        out);
      const move = clamp(way, -clay.cell * 0.6, clay.cell * 0.6);
      places[at] += out.x * move;
      places[at + 1] += out.y * move;
      places[at + 2] += out.z * move;
    }
    const x = places[at];
    const y = places[at + 1];
    const z = places[at + 2];
    out.toArray(normals, at);
    clay.describe(x, y, z, lumps, mix, body, current);
    for (const painter of clay.painters) {
      painter(x, y, z, out, mix.color);
    }
    mix.color.multiplyScalar(lightInFolds(clay, x, y, z, out, around)).toArray(colors, at);
    strongestBones(mix.bones, boneNumbers, weights, i * 4);
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.BufferAttribute(places, 3));
  skin.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  skin.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  skin.setAttribute('skinIndex', new THREE.BufferAttribute(boneNumbers, 4));
  skin.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  skin.setIndex(corners);
  return setFeel(skin, clay.feel);
}

/** The graphics card moves a point with at most four bones: the strongest ones, together 1. */
function strongestBones(bones, numbers, weights, at) {
  let total = 0;
  for (let slot = 0; slot < 4; slot += 1) {
    let best = -1;
    for (let k = 0; k < bones.length; k += 1) {
      if (bones[k] > 0.004 && (best < 0 || bones[k] > bones[best])) {
        best = k;
      }
    }
    if (best < 0) {
      break;
    }
    numbers[at + slot] = best;
    weights[at + slot] = bones[best];
    total += bones[best];
    bones[best] = 0;
  }
  if (total === 0) {
    weights[at] = 1;
    return;
  }
  for (let slot = 0; slot < 4; slot += 1) {
    weights[at + slot] /= total;
  }
}


/** The skin many times, one layer above the other. Every point remembers in its attribute root
    where it began on the skin, and how high it is, from 0 to 1. */
function growLayers(skin, { count, length, comb = [0, -0.35, 0] }) {
  const layers = [];
  const { position, normal } = skin.attributes;
  for (let layer = 0; layer < count; layer += 1) {
    const high = layer / (count - 1);
    const copy = skin.clone();
    const places = copy.attributes.position;
    const roots = new Float32Array(position.count * 4);
    for (let i = 0; i < position.count; i += 1) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const long = typeof length === 'function' ? length(x, y, z) : length;
      const out = long * high;
      const bend = long * high * high;
      places.setXYZ(i, x + normal.getX(i) * out + comb[0] * bend,
        y + normal.getY(i) * out + comb[1] * bend, z + normal.getZ(i) * out + comb[2] * bend);
      roots.set([x, y, z, high], i * 4);
    }
    copy.setAttribute('root', new THREE.BufferAttribute(roots, 4));
    layers.push(copy);
  }
  return joinShapes(layers);
}
