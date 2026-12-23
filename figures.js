/*
 * Figures: a skeleton of bones, and on it soft bodies of clay (clay.js) and hard shapes like
 * eyes, teeth and claws (shapes.js). When a bone turns, the skin around it follows, and at the
 * joints it bends softly. All pieces of a figure are drawn at once. Every figure can be built
 * with a fine skin for near the camera, or with a coarse one for far away.
 */
'use strict';

const BLACK = '#1d1a1c';
const WHITE = '#ffffff';
const FAR_CELL = 2.3;         // the squares of the skin for far away are so many times as large
const NO_TURN = new THREE.Matrix4();

/** Marks a bone as moving. type: 'walk' swings with the steps, 'knee' bends while its leg swings
    forward, 'flap' and 'wave' go with the time, 'spin' and 'steer' are the propeller and the
    flaps of the airplane (plane.js), 'pulse' makes it bigger and smaller, 'blink' closes
    eyelids now and then. axis: 'x', 'y' or 'z'. more: rest: its
    angles when it does not move, and other marks, see moveBones() in creatures.js. */
function moves(bone, type, axis, amount, phase = 0, speed = 1, more = {}) {
  const { rest, ...marks } = more;
  bone.userData.motion = { type, axis, amount, phase, speed, ...marks };
  bone.userData.rest = rest ?? [0, 0, 0];
  return bone;
}

/** Collects the bones and the pieces of a figure. */
class Figure {
  constructor(isNear = true) {
    this.isNear = isNear;
    this.root = new THREE.Bone();
    this.root.name = 'root';
    this.bones = [];
    this.pieces = [];
    this.limbCount = 0;
    this.addBone(this.root, [0, 0, 0], 0);
  }

  addBone(bone, place, limb) {
    Object.assign(bone, { place, limb, number: this.bones.length });
    this.bones.push(bone);
    return bone;
  }

  /** A new bone that turns around place, a point in the space of the figure. It moves together
      with its parent. */
  bone(name, place, parent = this.root) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(place[0] - parent.place[0], place[1] - parent.place[1],
      place[2] - parent.place[2]);
    parent.add(bone);
    return this.addBone(bone, place, parent.limb);
  }

  /** The first bone of a limb: a leg, an arm, an ear. Its clay melts into the body, but not into
      the other limbs. */
  limb(name, place, parent) {
    this.limbCount += 1;
    const bone = this.bone(name, place, parent);
    bone.limb = this.limbCount;
    return bone;
  }

  /** A row of bones along some points, each one hangs on the one before: for tails and necks.
      The last point is the tip and gets no bone. */
  chain(name, points, parent, isLimb = false) {
    let before = parent;
    return points.slice(0, -1).map((point, k) => {
      before = isLimb && k === 0 ? this.limb(name, point, before) : this.bone(name, point, before);
      return before;
    });
  }

  /** New clay for a part of the figure, see Clay in clay.js for the settings. Thin limbs would
      vanish between the large squares of the coarse skin, so there they are a little thicker. */
  clay(settings) {
    const cell = settings.cell * (this.isNear ? 1 : FAR_CELL);
    const clay = new Clay({ foldSize: settings.cell * 2, melt: settings.cell * 2, ...settings,
      cell, thinnest: this.isNear ? cell * 0.4 : cell * 0.75 });
    this.pieces.push({ source: clay, material: settings.material ?? FIGURE_MATERIAL });
    return clay;
  }

  /** New hard shapes that hang on a bone. */
  shapes(bone, feel = 'smooth', material = FIGURE_MATERIAL) {
    const shapes = new Shapes(feel, this.isNear ? 1 : 0.5);
    this.pieces.push({ source: shapes, bone, material });
    return shapes;
  }

  /** Hard shapes that bend along a row of bones, like wings. along(x, y, z) tells where on the row
      a point is: 0 at the first bone, 1 at the second one, and so on. */
  bentShapes(bones, along, feel = 'smooth', material = FIGURE_MATERIAL) {
    const shapes = new Shapes(feel, this.isNear ? 1 : 0.5);
    this.pieces.push({ source: shapes, bones, along, material });
    return shapes;
  }

  /** A leg that walks: it swings at the hip, bends its knee while it swings forward, and its foot
      stays flat on the ground. The three places are the hip, the knee and the ankle. amount: how
      far it swings, in radians. Returns the three bones. */
  leg(side, [hip, knee, ankle], parent, { amount = 0.5, bend = 0.8, phase } = {}) {
    const start = phase ?? (side < 0 ? 0 : Math.PI);
    const leg = this.limb(side < 0 ? 'leftLeg' : 'rightLeg', hip, parent);
    const shin = this.bone('shin', knee, leg);
    const foot = this.bone('foot', ankle, shin);
    moves(leg, 'walk', 'x', amount, start);
    moves(shin, 'knee', 'x', bend, start);
    moves(foot, 'walk', 'x', -amount, start);
    this.legs = { length: hip[1] - ankle[1], amount };
    return [leg, shin, foot];
  }

  /** The finished figure: one mesh for every material on the same skeleton. shadow: the radius
      of its shadow on the ground, 0 for none. */
  finish(shadow = 0) {
    const group = new THREE.Group();
    group.add(this.root);
    group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(this.bones);
    const parts = new Map();
    for (const { source, bone, bones, along, material } of this.pieces) {
      if (source instanceof Shapes && source.list.length === 0) {
        continue;
      }
      const geometry = source.finish(this.bones.length);
      if (bones !== undefined) {
        bindAlong(geometry, bones, along);
      } else if (bone !== undefined) {
        bindTo(geometry, bone.number);
      }
      parts.set(material, [...(parts.get(material) ?? []), geometry]);
    }
    for (const [material, list] of parts) {
      const mesh = new THREE.SkinnedMesh(joinShapes(list), material);
      mesh.bind(skeleton, NO_TURN);
      mesh.boundingSphere = mesh.geometry.boundingSphere.clone();
      mesh.boundingSphere.radius *= 1.3;                  // the parts move a little
      group.add(mesh);
    }
    group.userData.shadow = shadow;
    group.userData.radius = sizeOfPieces(group.children);
    if (this.legs !== undefined) {
      group.userData.legs = this.legs;                    // so that its feet do not slide
    }
    return group;
  }
}

/** How far the skins of a figure reach from their middle. */
function sizeOfPieces(parts) {
  const radii = parts.filter((part) => part.isMesh).map((mesh) =>
    mesh.geometry.boundingSphere.radius);
  return Math.max(...radii);
}

/** All points of a hard shape follow the same bone. */
function bindTo(geometry, bone) {
  const { count } = geometry.attributes.position;
  const numbers = new Uint16Array(count * 4);
  const weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    numbers[i * 4] = bone;
    weights[i * 4] = 1;
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(numbers, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
}

/** The points of a bent shape follow a row of bones, see Figure.bentShapes(). */
function bindAlong(geometry, bones, along) {
  const { position } = geometry.attributes;
  const numbers = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i += 1) {
    const place = along(position.getX(i), position.getY(i), position.getZ(i));
    const [joint, next] = nearestJoint(place, bones.length, 0.45);
    numbers.set([bones[joint - 1].number, bones[joint].number], i * 4);
    weights.set([1 - next, next], i * 4);
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(numbers, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
}

/** Puts the fine skin on a figure that has only its coarse one so far. fine: the same figure
    built with isNear = true, so it has the same bones. Only one of the two skins is shown, see
    chooseSkin() in creatures.js. */
function addFineSkin(figure, fine) {
  const { skeleton } = figure.children.find((part) => part.isSkinnedMesh);
  for (const part of fine.children) {
    if (part.isSkinnedMesh) {
      const skin = new THREE.SkinnedMesh(part.geometry, part.material);
      skin.bind(skeleton, NO_TURN);
      skin.boundingSphere = part.boundingSphere.clone();
      skin.userData.isFine = true;
      skin.visible = false;
      figure.add(skin);
    }
  }
  figure.userData.hasFineSkin = true;
}

/** A copy of a figure with bones of its own, so that it can move on its own. The shapes and
    materials are shared. */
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


// ----- Eyes -----

/** A part of a ball of radius 1 around the direction +z, from one angle to another. */
function eyeRing(from, to, corners) {
  const ring = new THREE.SphereGeometry(1, corners, 4, 0, Math.PI * 2, from, to - from);
  return ring.rotateX(Math.PI / 2);
}

/** Two big round eyes: a white ball, a colored iris with a dark rim, a large pupil and two
    spots of light. Eyelids close now and then, if lid is given.
    middle: the point between both eyes. apart: from there to each eye. size: the radius of an
    eye. turn: how far the eyes look outward. look: where the pupils look, [outward, up] in
    radians. iris: its color. pupil: how large iris and pupil are, in radians. lid: the color of
    the eyelids. open: how far they are open, 1 is wide open. angry: how much they are tilted down
    to the nose; tilted the other way, below 0, they look sad. */
function addEyes(figure, head, options) {
  const { middle, apart, size, turn = 0.25, look = [0, 0], iris = '#5b3a21', white = WHITE,
    pupil = [0.95, 0.62], lid = null, open = 0.75, angry = 0, material } = options;
  const [x, y, z] = middle;
  const eyes = figure.shapes(head, 'wet', material);
  const corners = eyes.corners(24, 10);
  for (const side of [-1, 1]) {
    const place = [x + side * apart, y, z];
    const sizes = [size, size, size];
    eyes.ball(size, white, place);
    const gaze = [-look[1], side * (turn + look[0]), 0];
    const lift = (share) => sizes.map((value) => value * share);
    if (iris !== null) {
      eyes.add(eyeRing(0, pupil[0], corners), iris, place, gaze, lift(1.012));
      eyes.tint((px, py, pz, color) => {
        // Lighter below, dark toward the rim
        color.multiplyScalar(0.75 + 0.9 * clamp((y - py) / size + 0.25, 0, 1));
      });
      eyes.add(eyeRing(pupil[0] - 0.09, pupil[0] + 0.03, corners), BLACK, place, gaze,
        lift(1.016));
    }
    eyes.add(eyeRing(0, pupil[1], corners), BLACK, place, gaze, lift(1.024));
    // The light spots sit on the same side of both eyes, as the light comes from there
    const outward = side * turn;
    eyes.add(eyeRing(0, 0.21, eyes.corners(12, 6)), WHITE, place, [-0.24 - look[1],
      outward + side * look[0] - 0.28, 0], lift(1.045));
    if (figure.isNear) {
      eyes.add(eyeRing(0, 0.1, 8), WHITE, place, [0.34 - look[1],
        outward + side * look[0] + 0.3, 0], lift(1.04));
    }
  }
  if (lid !== null) {
    addEyelids(figure, head, options, lid, open, angry);
  }
}

/** Eyelids: half balls around both eyes. They turn around the line through both eyes, so one
    bone moves both. */
function addEyelids(figure, head, { middle, apart, size, feel = 'skin' }, color, open, angry) {
  const [x, y, z] = middle;
  const bone = figure.bone('lids', [x, y, z], head);
  const lids = figure.shapes(bone, feel);
  for (const side of [-1, 1]) {
    const shell = new THREE.SphereGeometry(size * 1.07, lids.corners(22, 10), lids.corners(9, 5),
      0, Math.PI * 2, 0, Math.PI / 2);
    lids.add(shell, color, [x + side * apart, y, z], [-open, 0, side * angry]);
  }
  moves(bone, 'blink', 'x', open + 0.95);
}
