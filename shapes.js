/*
 * Tools to build figures from simple shapes, in the colors of the drawings: balls, capsules, cones,
 * drops, flat outlines and bent tubes. All shapes of one moving part become a single geometry, so
 * that the graphics card draws each part at once. Surfaces get crayon strokes, like the drawings.
 */
'use strict';

/** A picture of crayon strokes: light lines on white. Multiplied with the colors of the shapes. */
function paintCrayon() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#ffffff';
  pen.fillRect(0, 0, size, size);
  const random = createRandom(5);
  for (let stroke = 0; stroke < 260; stroke += 1) {
    const x = random() * size;
    const y = random() * size;
    const length = 6 + random() * 18;
    const light = Math.round(205 + random() * 45);
    pen.strokeStyle = `rgb(${light}, ${light}, ${light})`;
    pen.lineWidth = 0.8 + random() * 1.6;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + length * 0.8, y - length * 0.6);           // diagonal, as a child colors
    pen.stroke();
  }
  pen.fillStyle = '#ffffff';
  pen.fillRect(0, 0, 4, 4);             // a corner without strokes, see withoutStrokes()
  const picture = new THREE.CanvasTexture(canvas);
  picture.wrapS = THREE.RepeatWrapping;
  picture.wrapT = THREE.RepeatWrapping;
  picture.colorSpace = THREE.SRGBColorSpace;
  return picture;
}

/** Three steps of light for a cartoon look. */
function toonSteps() {
  const steps = new Uint8Array([110, 110, 110, 255, 185, 185, 185, 255, 255, 255, 255, 255]);
  const picture = new THREE.DataTexture(steps, 3, 1);
  picture.minFilter = THREE.NearestFilter;
  picture.magFilter = THREE.NearestFilter;
  picture.needsUpdate = true;
  return picture;
}

const CRAYON = paintCrayon();
const CLEAN_SPOT = [2 / 128, 1 - 2 / 128];      // the corner of the picture without strokes
const FIGURE_MATERIAL = new THREE.MeshToonMaterial({
  vertexColors: true, map: CRAYON, gradientMap: toonSteps(),
});
const GLOW_MATERIAL = new THREE.MeshBasicMaterial({ vertexColors: true, map: CRAYON });
const DOUBLE_MATERIAL = new THREE.MeshToonMaterial({
  vertexColors: true, map: CRAYON, gradientMap: FIGURE_MATERIAL.gradientMap, side: THREE.DoubleSide,
});


// ----- Collecting shapes -----

const shapeMatrix = new THREE.Matrix4();
const shapeRotation = new THREE.Quaternion();
const shapeEuler = new THREE.Euler();

/** Shapes for one moving part. Every shape gets its color, place, turn and size. */
class Shapes {
  constructor() {
    this.list = [];
  }

  /** place: [x, y, z]. turn: angles in radians around x, y and z. size: stretch in x, y, z. */
  add(geometry, color, place = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1]) {
    const shape = geometry.index === null ? geometry : geometry.toNonIndexed();
    shapeEuler.set(turn[0], turn[1], turn[2]);
    shapeRotation.setFromEuler(shapeEuler);
    shapeMatrix.compose(new THREE.Vector3(...place), shapeRotation, new THREE.Vector3(...size));
    shape.applyMatrix4(shapeMatrix);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(shape.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      tint.toArray(colors, i);
    }
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.list.push(shape);
    return this;
  }

  /** The shape added last gets no crayon strokes: for eyes, which should look clean. */
  withoutStrokes() {
    const uv = this.list.at(-1).attributes.uv;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, CLEAN_SPOT[0], CLEAN_SPOT[1]);
    }
    return this;
  }

  /** Small balls get few corners, large ones many, so that they look round. */
  ball(radius, color, place, size, turn) {
    let around = 14;
    let rings = 10;
    if (radius < 0.06) {
      around = 8;
      rings = 6;
    } else if (radius >= 0.3) {
      around = 20;
      rings = 14;
    }
    return this.add(new THREE.SphereGeometry(radius, around, rings), color, place, turn, size);
  }

  /** A capsule from a point to another one. */
  limb(radius, from, to, color) {
    const way = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const length = way.length();
    const shape = new THREE.CapsuleGeometry(radius, Math.max(0.001, length), 3, 8);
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
    const geometry = new THREE.BoxGeometry(width, height, depth, 4, 4, 4);
    const points = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const half = [width / 2 - round, height / 2 - round, depth / 2 - round];
    const point = new THREE.Vector3();
    const core = new THREE.Vector3();
    for (let i = 0; i < points.count; i += 1) {
      point.fromBufferAttribute(points, i);
      // Every point moves to its nearest point on a smaller box, then outward by round
      core.set(clamp(point.x, -half[0], half[0]), clamp(point.y, -half[1], half[1]),
        clamp(point.z, -half[2], half[2]));
      const outward = point.sub(core).normalize();
      normals.setXYZ(i, outward.x, outward.y, outward.z);
      points.setXYZ(i, core.x + outward.x * round, core.y + outward.y * round,
        core.z + outward.z * round);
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
    return this.add(new THREE.LatheGeometry(outline, 14), color, place, turn, size);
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

  /** A bent tube through some points, thinner toward its end. */
  tube(points, radius, color, endRadius = radius * 0.3) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geometry = new THREE.TubeGeometry(curve, 16, radius, 7, false);
    const places = geometry.attributes.position;
    const center = new THREE.Vector3();
    // Narrow the tube toward the end: every ring gets closer to its middle point
    const rings = 17;
    const around = 8;
    for (let ring = 0; ring < rings; ring += 1) {
      curve.getPoint(ring / (rings - 1), center);
      const share = lerp(1, endRadius / radius, ring / (rings - 1));
      for (let k = 0; k < around; k += 1) {
        const i = ring * around + k;
        places.setXYZ(i, center.x + (places.getX(i) - center.x) * share,
          center.y + (places.getY(i) - center.y) * share,
          center.z + (places.getZ(i) - center.z) * share);
      }
    }
    geometry.computeVertexNormals();
    return this.add(geometry, color);
  }

  /** All shapes as one geometry. */
  finish() {
    let count = 0;
    for (const shape of this.list) {
      count += shape.attributes.position.count;
    }
    const merged = new THREE.BufferGeometry();
    for (const [name, width] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
      const values = new Float32Array(count * width);
      let offset = 0;
      for (const shape of this.list) {
        const attribute = shape.attributes[name];
        if (attribute !== undefined) {
          values.set(attribute.array.subarray(0, attribute.count * width), offset);
        }
        offset += shape.attributes.position.count * width;
      }
      merged.setAttribute(name, new THREE.BufferAttribute(values, width));
    }
    merged.computeBoundingSphere();
    return merged;
  }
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

/** A zigzag line as a flat band, for mouths and lightning. */
function zigzagOutline(width, height, teeth, thickness) {
  const top = [];
  for (let k = 0; k <= teeth * 2; k += 1) {
    top.push([-width / 2 + (k * width) / (teeth * 2), k % 2 === 0 ? 0 : -height]);
  }
  const bottom = top.map(([x, y]) => [x, y - thickness]).reverse();
  return [...top, ...bottom];
}

/** A star with points corners. */
function starOutline(outer, inner, points = 5) {
  const outline = [];
  for (let k = 0; k < points * 2; k += 1) {
    const angle = Math.PI / 2 + (k * Math.PI) / points;
    const radius = k % 2 === 0 ? outer : inner;
    outline.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return outline;
}

/** A round wing or petal from its root at 0, 0 to its tip at length, 0. */
function roundWing(length, width) {
  const outline = [];
  for (let k = 0; k <= 14; k += 1) {
    const angle = (k / 14) * Math.PI * 2;
    outline.push([(length / 2) * (1 - Math.cos(angle)), (width / 2) * Math.sin(angle)]);
  }
  return outline;
}

/** The same outline seen in a mirror, for the wing on the other side. */
const mirrored = (outline) => outline.map(([x, y]) => [-x, y]);


/** A moving part with its shapes, turning around its pivot. glow: it shines by itself. */
function makePart(name, shapes, pivot = [0, 0, 0], material = FIGURE_MATERIAL) {
  const mesh = new THREE.Mesh(shapes.finish(), material);
  mesh.name = name;
  mesh.position.set(...pivot);
  return mesh;
}

/** Shapes built around a pivot: their places are relative to it. */
function partAt(name, pivot, build, material) {
  const shapes = new Shapes();
  build(shapes);
  return makePart(name, shapes, pivot, material);
}

/** A dark round shadow on the ground below a figure. */
const SHADOW_MATERIAL = new THREE.MeshBasicMaterial({
  color: '#203018', transparent: true, opacity: 0.28, depthWrite: false,
});

function makeShadow(radius) {
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(radius, 16), SHADOW_MATERIAL);
  shadow.rotation.x = -Math.PI / 2;
  shadow.name = 'shadow';
  return shadow;
}


// ----- All parts of a figure drawn at once -----

const MERGED_MATERIALS = [FIGURE_MATERIAL, GLOW_MATERIAL, DOUBLE_MATERIAL];
const NO_TURN = new THREE.Matrix4();

/** Puts the parts of a figure together into one skinned mesh for each material: every part
    becomes a bone, which moves its points as the part moved before. So the parts still move,
    but the graphics card draws the whole figure at once. Other meshes, like the shadow, stay as
    they are. The bones keep the names and the motions of the parts. */
function mergeFigure(figure) {
  figure.updateMatrixWorld(true);
  const root = new THREE.Bone();
  root.name = 'root';
  const bones = [root];
  const boneOf = new Map([[figure, root]]);
  const pieces = new Map(MERGED_MATERIALS.map((material) => [material, []]));
  const merged = [];
  figure.traverse((part) => {
    if (part === figure || !part.isMesh || !pieces.has(part.material)) {
      return;
    }
    const bone = new THREE.Bone();
    bone.name = part.name;
    bone.position.copy(part.position);
    bone.quaternion.copy(part.quaternion);
    bone.scale.copy(part.scale);
    bone.userData = part.userData;
    (boneOf.get(part.parent) ?? root).add(bone);
    boneOf.set(part, bone);
    bones.push(bone);
    pieces.get(part.material).push({ part, bone: bones.length - 1 });
    merged.push(part);
  });
  for (const part of merged) {
    part.removeFromParent();
  }
  figure.add(root);
  figure.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  for (const [material, list] of pieces) {
    if (list.length > 0) {
      const mesh = new THREE.SkinnedMesh(skinnedShape(list), material);
      mesh.bind(skeleton, NO_TURN);
      mesh.boundingSphere = mesh.geometry.boundingSphere.clone();
      mesh.boundingSphere.radius *= 1.3;          // the parts move a little
      figure.add(mesh);
    }
  }
  return figure;
}

/** The shapes of several parts as one geometry, each point bound to the bone of its part. */
function skinnedShape(list) {
  const shapes = list.map(({ part }) => {
    const shape = part.geometry.index === null ? part.geometry.clone()
      : part.geometry.toNonIndexed();
    return shape.applyMatrix4(part.matrixWorld);
  });
  let count = 0;
  for (const shape of shapes) {
    count += shape.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  for (const [name, width] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const values = new Float32Array(count * width);
    let offset = 0;
    for (const shape of shapes) {
      const attribute = shape.attributes[name];
      if (attribute !== undefined) {
        values.set(attribute.array.subarray(0, attribute.count * width), offset);
      }
      offset += shape.attributes.position.count * width;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(values, width));
  }
  const boneNumbers = new Uint16Array(count * 4);
  const weights = new Float32Array(count * 4);
  let point = 0;
  shapes.forEach((shape, k) => {
    for (let i = 0; i < shape.attributes.position.count; i += 1) {
      boneNumbers[point * 4] = list[k].bone;
      weights[point * 4] = 1;
      point += 1;
    }
  });
  merged.setAttribute('skinIndex', new THREE.BufferAttribute(boneNumbers, 4));
  merged.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  merged.computeBoundingSphere();
  return merged;
}

/** A copy of a merged figure with bones of its own, so that it can move on its own. The shapes
    and materials are shared. */
function cloneFigure(template) {
  const copy = template.clone();
  const templateBones = [];
  template.traverse((part) => {
    if (part.isBone) {
      templateBones.push(part);
    }
  });
  const copyBones = [];
  copy.traverse((part) => {
    if (part.isBone) {
      copyBones.push(part);
    }
  });
  let skeleton = null;
  copy.traverse((part) => {
    if (part.isSkinnedMesh) {
      if (skeleton === null) {
        const bones = part.skeleton.bones.map((bone) => copyBones[templateBones.indexOf(bone)]);
        skeleton = new THREE.Skeleton(bones, part.skeleton.boneInverses);
      }
      part.bind(skeleton, NO_TURN);
    }
  });
  return copy;
}
