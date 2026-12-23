/*
 * The bats live in the caves and are harmless. By day they fly to and fro in the tunnels; at
 * night they fly out of the entrance and circle in the dark sky near their cave, and at dawn
 * they fly back in. Their bodies are built in flyers.js.
 */
'use strict';

const BAT_CIRCLE = [15, 55];      // meters: how far from the entrance they circle at night
const BAT_HEIGHT = [8, 26];       // meters above the ground

const batRandom = createRandom(6363);

/** Flying toward a point at its speed. Returns true when it is there. */
function batFliesTo(creature, seconds, x, y, z) {
  const dx = x - creature.x;
  const dy = y - creature.y;
  const dz = z - creature.z;
  const distance = Math.hypot(dx, dy, dz);
  const step = Math.min(distance, creature.kind.speed * 1.5 * seconds);
  if (distance > 0.01) {
    creature.x += (dx / distance) * step;
    creature.y += (dy / distance) * step;
    creature.z += (dz / distance) * step;
    creature.heading = Math.atan2(dx, dz);
  }
  creature.speed = creature.kind.speed;
  return distance < 1;
}

/** For every update of a bat: in its cave by day, around it in the sky at night. */
function moveBat(creature, seconds, time) {
  const isNight = weather.userData.daylight < 0.3;
  const state = creature.batState ?? 'cave';
  const door = doorOf(creature.cave ?? creature.home);
  if (state === 'cave') {
    if (isNight) {
      creature.direction = -1;
      creature.home = creature.cave;
      creature.batState = 'leaving';
    }
    moveInCave(creature, seconds, time);
    return;
  }
  if (state === 'leaving') {
    // Along the tunnel to the entrance, then out into the night
    creature.along -= creature.kind.speed * seconds;
    if (creature.along > -DOOR_WAY) {
      const spot = caveSpot(creature.cave, creature.along);
      Object.assign(creature, { x: spot.x, z: spot.z, y: spot.floor + spot.roof * 0.55,
        heading: Math.atan2(-spot.alongX, -spot.alongZ), speed: creature.kind.speed });
      return;
    }
    Object.assign(creature, { cave: null, batState: 'outside', angle: batRandom() * 6,
      radius: lerp(...BAT_CIRCLE, batRandom()), height: lerp(...BAT_HEIGHT, batRandom()) });
    return;
  }
  if (state === 'outside') {
    if (!isNight) {
      creature.batState = 'returning';
      return;
    }
    // A wobbly circle around the entrance, high above the ground
    creature.angle += (creature.kind.speed / creature.radius) * seconds;
    const wobble = 1 + 0.2 * Math.sin(time * 0.7 + creature.seed);
    const x = door.x + Math.cos(creature.angle) * creature.radius * wobble;
    const z = door.z + Math.sin(creature.angle) * creature.radius * wobble;
    const y = groundHeight(x, z) + creature.height + 2 * Math.sin(time * 2.1 + creature.seed);
    batFliesTo(creature, seconds, x, y, z);
    return;
  }
  // At dawn back to the entrance and into the cave
  if (batFliesTo(creature, seconds, door.x, door.height + 3, door.z)) {
    Object.assign(creature, { cave: creature.home, along: -DOOR_WAY, side: 0, direction: 1,
      batState: 'cave' });
  }
}

WAYS.caveFly = moveBat;
RETURNS.caveFly = (creature) => {
  Object.assign(creature, { cave: creature.cave ?? creature.home, along: 12, batState: 'cave' });
};
