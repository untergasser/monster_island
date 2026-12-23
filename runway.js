/*
 * The runway of the airplane beside the start: grey asphalt with white stripes, lamps along its
 * edges that shine at night, and a windsock. Where it lies comes from RUNWAY in island.js, there
 * the ground is flat. The airplane itself is in plane.js.
 */
'use strict';

const RUNWAY_PIXELS = [2048, 128];        // the picture along and across the runway
const LAMP_STEP = 11.8;                   // meters from one lamp to the next

/** The picture of the asphalt from above: its long side goes from west to east. The numbers at
    both ends tell the direction in which one starts there, as on every airport: 09 is east. */
function paintRunway() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = RUNWAY_PIXELS;
  const pen = canvas.getContext('2d');
  const perMeter = canvas.width / (2 * RUNWAY.halfWidth);
  pen.fillStyle = '#5d6066';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  // Grains of the asphalt, some patches, and dark traces of tires where the airplane lands
  for (let k = 0; k < 9000; k += 1) {
    const shade = 70 + 60 * hash(k, 1, 45);
    pen.fillStyle = `rgba(${shade}, ${shade}, ${shade + 6}, 0.35)`;
    pen.fillRect(hash(k, 2, 45) * canvas.width, hash(k, 3, 45) * canvas.height, 2, 1);
  }
  for (let k = 0; k < 26; k += 1) {
    const isWest = k % 2 === 0;
    const start = (isWest ? 24 : 150) + 45 * hash(k, 4, 45);
    pen.fillStyle = 'rgba(30, 30, 34, 0.16)';
    pen.fillRect(start * perMeter, canvas.height * (0.36 + 0.26 * hash(k, 5, 45)),
      (8 + 14 * hash(k, 6, 45)) * perMeter, 2);
  }
  pen.fillStyle = '#f3f3ee';
  pen.fillRect(0, 5, canvas.width, 3);
  pen.fillRect(0, canvas.height - 8, canvas.width, 3);
  for (let along = 34; along < 2 * RUNWAY.halfWidth - 34; along += 12) {
    pen.fillRect(along * perMeter, canvas.height / 2 - 2, 6 * perMeter, 4);
  }
  for (const [end, turn, number] of [[0, 1, '09'], [canvas.width, -1, '27']]) {
    pen.save();
    pen.translate(end, canvas.height / 2);
    pen.rotate(turn > 0 ? 0 : Math.PI);
    for (let stripe = 0; stripe < 8; stripe += 1) {
      const across = (stripe < 4 ? stripe - 4 : stripe - 3) * 12.5;
      pen.fillRect(3 * perMeter, across - 3.5, 9 * perMeter, 7);
    }
    pen.translate(20 * perMeter, 0);
    pen.rotate(Math.PI / 2);
    pen.font = 'bold 56px Arial, Helvetica, sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(number, 0, 0);
    pen.restore();
  }
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  return picture;
}

/** The asphalt lies flat on the ground. It is drawn a little nearer to the camera than it is, so
    that the ground does not cover it. */
function buildAsphalt() {
  const shape = new THREE.PlaneGeometry(2 * RUNWAY.halfWidth, 2 * RUNWAY_HALF, 24, 1);
  shape.rotateX(-Math.PI / 2);
  const material = new THREE.MeshLambertMaterial({ map: paintRunway(), polygonOffset: true,
    polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  const asphalt = new THREE.Mesh(shape, material);
  asphalt.position.set(RUNWAY.x, RUNWAY.level + 0.02, RUNWAY.z);
  return asphalt;
}

/** Small lamps along both edges. Every lamp also has a point of light that is always a few pixels
    large: so one finds the runway from far away, also at night. */
function buildLamps() {
  const lamps = [];
  const lights = [];
  for (const side of [-1, 1]) {
    for (let along = -RUNWAY.halfWidth; along <= RUNWAY.halfWidth + 0.1; along += LAMP_STEP) {
      const place = [RUNWAY.x + along, RUNWAY.level + 0.08,
        RUNWAY.z + side * (RUNWAY_HALF + 0.7)];
      lamps.push(new THREE.SphereGeometry(0.16, 8, 6).translate(...place));
      lights.push(place[0], place[1] + 0.2, place[2]);
    }
  }
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
  const group = new THREE.Group();
  group.add(new THREE.Mesh(joinShapes(lamps), new THREE.MeshBasicMaterial({ color: '#fff0b8' })),
    new THREE.Points(points, new THREE.PointsMaterial({ color: '#ffd98a', size: 3.5,
      sizeAttenuation: false, fog: false, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending })));
  return group;
}

/** A windsock on a pole: rings of red and white cloth that hang down a little. */
function addWindsock(shapes, x, z) {
  const top = RUNWAY.level + 5.2;
  shapes.feel = 'metal';
  shapes.limb(0.055, [x, RUNWAY.level, z], [x, top, z], '#d9dce0');
  shapes.ball(0.09, '#ffcf2a', [x, top + 0.08, z]);
  shapes.feel = 'cloth';
  shapes.sheet(20, 16, WHITE, {
    at: (u, v) => {
      const around = v * Math.PI;
      const wide = lerp(0.42, 0.2, u);
      return [x + 0.1 + 2.3 * u, top - 0.25 - 0.55 * u * u + Math.cos(around) * wide,
        z + Math.sin(around) * wide];
    },
    thick: () => 0.01,
    paint: (u, v, color) => {
      color.set(Math.floor(u * 5) % 2 === 0 ? '#e2302c' : '#f7f5f0');
    },
  });
}

/** Everything that stands still at the runway. */
function buildRunway() {
  const group = new THREE.Group();
  group.name = 'runway';
  const shapes = new Shapes('metal');
  addWindsock(shapes, RUNWAY.x - 88, RUNWAY.z - 15);
  const things = new THREE.Mesh(shapes.finish(), FIGURE_MATERIAL);
  group.add(buildAsphalt(), buildLamps(), things);
  return group;
}
