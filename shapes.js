/*
 * Tools to build things from simple shapes: balls, capsules, cones, drops, flat outlines and bent
 * tubes, for everything with hard edges: eyes, teeth, claws, swords, fences. All shapes of one
 * thing become a single geometry, so that the graphics card draws it at once. How a surface
 * feels (wood, metal, horn) comes from skin.js, soft bodies are made in clay.js.
 */
'use strict';

// ----- Collecting shapes -----

const shapeMatrix = new THREE.Matrix4();
const shapeRotation = new THREE.Quaternion();
const shapeEuler = new THREE.Euler();

/** Shapes for one thing. Every shape gets its color, place, turn and size. feel: how the surface
    feels, see FEELS in skin.js; it can be changed between two shapes. fineness: 1, or less for
    things far away, whose round shapes need fewer corners. */
class Shapes {
  constructor(feel = 'smooth', fineness = 1) {
    this.list = [];
    this.feel = feel;
    this.fineness = fineness;
  }

  /** A number of corners for a round shape, fewer for things far away. */
  corners(count, least = 5) {
    return Math.max(least, Math.round(count * this.fineness));
  }

  /** place: [x, y, z]. turn: angles in radians around x, y and z. size: stretch in x, y, z. */
  add(geometry, color, place = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1]) {
    shapeEuler.set(turn[0], turn[1], turn[2]);
    shapeRotation.setFromEuler(shapeEuler);
    shapeMatrix.compose(new THREE.Vector3(...place), shapeRotation, new THREE.Vector3(...size));
    geometry.applyMatrix4(shapeMatrix);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      tint.toArray(colors, i);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.list.push(setFeel(geometry, this.feel));
    return this;
  }

  /** Changes the colors of the shape added last with a function (x, y, z, color). */
  tint(painter) {
    const { position, color } = this.list.at(-1).attributes;
    const mixed = new THREE.Color();
    for (let i = 0; i < position.count; i += 1) {
      mixed.fromBufferAttribute(color, i);
      painter(position.getX(i), position.getY(i), position.getZ(i), mixed);
      mixed.toArray(color.array, i * 3);
    }
    return this;
  }

  /** Small balls get few corners, large ones many, so that they look round. */
  ball(radius, color, place, size, turn) {
    let around = 18;
    let rings = 12;
    if (radius < 0.03) {
      around = 10;
      rings = 7;
    } else if (radius >= 0.3) {
      around = 28;
      rings = 18;
    }
    return this.add(new THREE.SphereGeometry(radius, this.corners(around, 6),
      this.corners(rings, 4)), color, place, turn, size);
  }

  /** A capsule from a point to another one. */
  limb(radius, from, to, color) {
    const way = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const length = way.length();
    const shape = new THREE.CapsuleGeometry(radius, Math.max(0.001, length), this.corners(4, 2),
      this.corners(12));
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0),
      way.clone().normalize());
    const angles = new THREE.Euler().setFromQuaternion(turn);
    const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    return this.add(shape, color, middle, [angles.x, angles.y, angles.z]);
  }

  box(width, height, depth, color, place, turn) {
    return this.add(new THREE.BoxGeometry(width, height, depth), color, place, turn);
  }

  /** A box with round edges. round: the radius of the edges. */
  softBox(width, height, depth, round, color, place, turn) {
    const pieces = this.fineness < 1 ? 4 : 8;
    const geometry = new THREE.BoxGeometry(width, height, depth, pieces, pieces, pieces);
    const points = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const halves = [width / 2, height / 2, depth / 2];
    const point = [0, 0, 0];
    const outward = new THREE.Vector3();
    for (let i = 0; i < points.count; i += 1) {
      point[0] = points.getX(i);
      point[1] = points.getY(i);
      point[2] = points.getZ(i);
      const core = halves.map((half, axis) => {
        // Most lines of the net are near the edges, where the box is bent
        const along = Math.round(((point[axis] / half + 1) / 2) * pieces);
        const fromEdge = Math.min(along, pieces - along) / (pieces / 2);
        point[axis] = Math.sign(point[axis]) * (half - round * Math.min(1, fromEdge * 1.34));
        if (fromEdge === 1) {
          point[axis] = 0;
        }
        return clamp(point[axis], round - half, half - round);
      });
      // Every point moves to its nearest point on a smaller box, then outward by round
      outward.set(point[0] - core[0], point[1] - core[1], point[2] - core[2]).normalize();
      normals.setXYZ(i, outward.x, outward.y, outward.z);
      points.setXYZ(i, core[0] + outward.x * round, core[1] + outward.y * round,
        core[2] + outward.z * round);
    }
    return this.add(geometry, color, place, turn);
  }

  /** A cone from its round base to its tip, for claws, horns and teeth. */
  spike(radius, base, tip, color, sides = 6) {
    const way = new THREE.Vector3(tip[0] - base[0], tip[1] - base[1], tip[2] - base[2]);
    const length = way.length();
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0),
      way.clone().normalize());
    const angles = new THREE.Euler().setFromQuaternion(turn);
    const middle = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2, (base[2] + tip[2]) / 2];
    return this.add(new THREE.ConeGeometry(radius, length, sides), color, middle,
      [angles.x, angles.y, angles.z]);
  }

  cone(radius, height, color, place, turn, sides = 8) {
    return this.add(new THREE.ConeGeometry(radius, height, sides), color, place, turn);
  }

  cylinder(top, bottom, height, color, place, turn, sides = 10) {
    return this.add(new THREE.CylinderGeometry(top, bottom, height, sides), color, place, turn);
  }

  /** A drop with its point at the top, like a flame or a leaf. */
  drop(radius, height, color, place, size, turn) {
    const outline = [];
    for (let k = 0; k <= 12; k += 1) {
      const t = k / 12;
      const width = Math.sin(Math.PI * t) * Math.pow(1 - t, 0.15) * (1 - 0.65 * t);
      outline.push(new THREE.Vector2(Math.max(0.001, radius * width * 1.2), height * t));
    }
    return this.add(new THREE.LatheGeometry(outline, this.corners(18, 7)), color, place, turn,
      size);
  }

  /** A flat shape from an outline of [x, y] points, a little thick. Good for wings and leaves.
      soft: the edges are rounded by this much, the shape grows by it on every side. */
  flat(outline, thickness, color, place, turn, size, soft = 0) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: thickness, bevelEnabled: soft > 0, bevelThickness: soft, bevelSize: soft,
      bevelSegments: 3,
    });
    geometry.translate(0, 0, -thickness / 2);
    return this.add(geometry, color, place, turn, size);
  }

  /** A bent tube through some points, thinner toward its end. radius: one number, or a list with
      a radius for every point. */
  tube(points, radius, color, endRadius = radius * 0.3) {
    const radii = Array.isArray(radius) ? radius : [radius, endRadius];
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const pieces = this.corners(20, 8);
    const around = this.corners(10);
    const geometry = new THREE.TubeGeometry(curve, pieces, 1, around, false);
    const places = geometry.attributes.position;
    const center = new THREE.Vector3();
    // Every ring gets as wide as the tube is there
    for (let ring = 0; ring <= pieces; ring += 1) {
      curve.getPointAt(ring / pieces, center);
      const along = curve.getUtoTmapping(ring / pieces) * (radii.length - 1);
      const k = Math.min(Math.floor(along), radii.length - 2);
      const share = radii.length === 2 ? lerp(radii[0], radii[1], ring / pieces)
        : lerp(radii[k], radii[k + 1], along - k);
      for (let k = 0; k <= around; k += 1) {
        const i = ring * (around + 1) + k;
        places.setXYZ(i, center.x + (places.getX(i) - center.x) * share,
          center.y + (places.getY(i) - center.y) * share,
          center.z + (places.getZ(i) - center.z) * share);
      }
    }
    return this.add(geometry, color);
  }

  /** A thin bent sheet for wings, leaves and petals. at(u, v) returns the place of a point, u from
      0 to 1 along the sheet, v from -1 to 1 across it. thick(u, v): half its thickness there.
      paint(u, v, color, isFront) mixes its color. Its front is where one looks when u goes up
      and v goes to the right. */
  sheet(columns, rows, color, { at, thick, paint }) {
    const across = this.corners(rows, 3);
    const along = this.corners(columns, 4);
    const net = layRows(at, across, along);
    for (const front of [1, -1]) {
      const geometry = new THREE.PlaneGeometry(1, 1, across, along);
      const places = geometry.attributes.position;
      const colors = [];
      const mixed = new THREE.Color();
      for (let i = 0; i < places.count; i += 1) {
        const column = i % (across + 1);
        const row = Math.floor(i / (across + 1));
        const v = (column / across) * 2 - 1;
        const u = row / along;
        const { x, y, z } = net[row][column];
        const out = directionOut(net, row, column).multiplyScalar(front * thick(u, v));
        places.setXYZ(i, x + out.x, y + out.y, z + out.z);
        mixed.set(color);
        if (paint !== undefined) {
          paint(u, v, mixed, front < 0);
        }
        colors.push(mixed.r, mixed.g, mixed.b);
      }
      if (front < 0) {
        turnInsideOut(geometry);
      }
      geometry.computeVertexNormals();
      this.add(geometry, color);
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    }
    return this;
  }

  /** A round thing like a vase or a hat: outline is a list of [distance from the axis, height]. */
  lathe(outline, color, place, turn, size, around = 28) {
    const points = outline.map(([x, y]) => new THREE.Vector2(Math.max(x, 0.0001), y));
    return this.add(new THREE.LatheGeometry(points, this.corners(around, 8)), color, place, turn,
      size);
  }

  /** All shapes as one geometry. */
  finish() {
    return joinShapes(this.list);
  }
}

/** The places of all points of a sheet, row by row, see Shapes.sheet(). */
function layRows(at, across, along) {
  const rows = [];
  for (let row = 0; row <= along; row += 1) {
    const line = [];
    for (let column = 0; column <= across; column += 1) {
      line.push(new THREE.Vector3(...at(row / along, (column / across) * 2 - 1)));
    }
    rows.push(line);
  }
  return rows;
}

/** The direction out of a sheet at one of its points: at right angles to both ways along it,
    which are seen from the points beside it. */
function directionOut(net, row, column) {
  const lastRow = net.length - 1;
  const lastColumn = net[0].length - 1;
  const along = net[Math.min(row + 1, lastRow)][column].clone()
    .sub(net[Math.max(row - 1, 0)][column]);
  // At its pointed ends a sheet has no width: there the next row tells the way across
  const inside = net[clamp(row, 1, lastRow - 1)];
  const across = inside[Math.min(column + 1, lastColumn)].clone()
    .sub(inside[Math.max(column - 1, 0)]);
  return across.cross(along).normalize().negate();
}

/** Turns all triangles of a geometry around, so that its other side is seen. */
function turnInsideOut(geometry) {
  const corners = geometry.index.array;
  for (let k = 0; k < corners.length; k += 3) {
    [corners[k], corners[k + 1]] = [corners[k + 1], corners[k]];
  }
}

/** The attributes of the points of all figures: how many numbers, and of which type. */
const POINT_VALUES = {
  position: [3, Float32Array], normal: [3, Float32Array], color: [3, Float32Array],
  pattern: [4, Uint8Array], feel: [2, Float32Array], skinIndex: [4, Uint16Array],
  skinWeight: [4, Float32Array], root: [4, Float32Array],
};

/** Joins some geometries into one. It has the attributes of the first one. */
function joinShapes(list) {
  let count = 0;
  let cornerCount = 0;
  for (const shape of list) {
    count += shape.attributes.position.count;
    cornerCount += shape.index === null ? shape.attributes.position.count : shape.index.count;
  }
  const joined = new THREE.BufferGeometry();
  const names = Object.keys(POINT_VALUES).filter((name) => list[0].attributes[name] !== undefined);
  for (const name of names) {
    const [width, Numbers] = POINT_VALUES[name];
    const values = new Numbers(count * width);
    let offset = 0;
    for (const shape of list) {
      values.set(shape.attributes[name].array.subarray(0, shape.attributes.position.count * width),
        offset);
      offset += shape.attributes.position.count * width;
    }
    joined.setAttribute(name, new THREE.BufferAttribute(values, width, name === 'pattern'));
  }
  const corners = count > 65535 ? new Uint32Array(cornerCount) : new Uint16Array(cornerCount);
  let slot = 0;
  let first = 0;
  for (const shape of list) {
    const points = shape.attributes.position.count;
    const length = shape.index === null ? points : shape.index.count;
    for (let k = 0; k < length; k += 1) {
      corners[slot] = first + (shape.index === null ? k : shape.index.getX(k));
      slot += 1;
    }
    first += points;
  }
  joined.setIndex(new THREE.BufferAttribute(corners, 1));
  joined.computeBoundingSphere();
  return joined;
}

/** A surface from single points and triangles, for plants and stones. Every point has its own
    color and a spot in a painted picture (see plants.js), from 0 to 1. */
class Surface {
  constructor() {
    this.places = [];
    this.normals = [];
    this.colors = [];
    this.spots = [];
    this.corners = [];        // three points for every triangle
  }

  /** Returns the number of the new point. */
  addPoint([x, y, z], [normalX, normalY, normalZ], color, [spotX, spotY]) {
    this.places.push(x, y, z);
    this.normals.push(normalX, normalY, normalZ);
    this.colors.push(color.r, color.g, color.b);
    this.spots.push(spotX, spotY);
    return this.places.length / 3 - 1;
  }

  addTriangle(a, b, c) {
    this.corners.push(a, b, c);
  }

  /** Two triangles between four points that follow each other around the square. */
  addSquare(a, b, c, d) {
    this.corners.push(a, b, c, a, c, d);
  }

  /** Adds a shape of Three.js. color: a color, or a function (x, y, z, normal) that returns one,
      for the place after moving. All its points get the same spot in the picture. */
  addShape(geometry, color, spot, place = [0, 0, 0], size = [1, 1, 1], turn = [0, 0, 0]) {
    const shape = geometry.clone();
    shapeEuler.set(turn[0], turn[1], turn[2]);
    shapeRotation.setFromEuler(shapeEuler);
    shapeMatrix.compose(new THREE.Vector3(...place), shapeRotation, new THREE.Vector3(...size));
    shape.applyMatrix4(shapeMatrix);
    const { position, normal } = shape.attributes;
    const fixed = typeof color === 'function' ? null : new THREE.Color(color);
    const first = this.places.length / 3;
    const pointNormal = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      const point = [position.getX(i), position.getY(i), position.getZ(i)];
      pointNormal.set(normal.getX(i), normal.getY(i), normal.getZ(i));
      const pointColor = fixed ?? color(...point, pointNormal);
      this.addPoint(point, pointNormal.toArray(), pointColor, spot);
    }
    const count = shape.index === null ? position.count : shape.index.count;
    for (let corner = 0; corner < count; corner += 1) {
      const index = shape.index === null ? corner : shape.index.getX(corner);
      this.corners.push(first + index);
    }
    return first;
  }

  finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.places, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.spots, 2));
    geometry.setIndex(this.corners);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

// ----- Outlines for flat shapes -----

/** A pointed oval, like a leaf, a little wider at the bottom. */
function leafOutline(halfWidth, height) {
  const outline = [];
  for (let k = 0; k <= 16; k += 1) {
    const t = -1 + k / 8;
    outline.push([halfWidth * (1 - t * t) * (1 - 0.2 * t), (height / 2) * t]);
  }
  for (let k = 15; k >= 1; k -= 1) {
    const t = -1 + k / 8;
    outline.push([-halfWidth * (1 - t * t) * (1 - 0.2 * t), (height / 2) * t]);
  }
  return outline;
}
