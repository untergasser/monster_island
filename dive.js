/*
 * Diving. Where she swims, she dives with the key for running: shift, the blue arrow on a touch
 * screen, or the left button of a controller. Then she swims on by herself and is steered like the
 * airplane: up and down, curves to the side, faster and slower (see readCommand() in controls.js).
 * At the surface she swims as before again. Below the water one sees only what is near, everything
 * else fades into blue, the deeper the darker.
 */
'use strict';

const DIVER_SPEED = 2.6;          // meters per second, by herself ...
const DIVER_FAST = 5;             // ... and as fast as she can
const DIVER_TURN = 1.5;           // radians per second in a curve
const DIVER_NOSE = 1;             // radians: so steeply she swims down or up
const DIVER_BELOW = 0.35;         // meters: her place is a little below her lying body
const DIVE_HINT = 90;             // seconds until she is told again how to dive
const WATER_HAZE = [new THREE.Color('#2b8ea6'), new THREE.Color('#08304e')];    // above, deep down
const LAVA_HAZE = new THREE.Color('#ff5a14');

/** Is she steered like an airplane: in it, or under water? */
const isSteering = () => player.plane !== null || player.dive !== null;

/** She swims at the surface: tells her now and then that she can dive, and lets her dive. Returns
    true if she does. */
function mayDive(command, time) {
  const { x, z } = player;
  const isDeep = waterLevel(x, z) - groundHeight(x, z) > SWIM_DEPTH + 0.6;
  if (!player.isSwimming || !isDeep || lavaLevel(x, z) > 0) {
    return false;
  }
  if (command.wantsDive) {
    player.dive = { nose: -0.75 };
    tellWhatToPress('Leertaste: hoch, Umschalttaste: runter, W: schneller',
      'Roter Pfeil: hoch, blauer Pfeil: runter',
      `Nach vorn: runter, nach hinten: hoch. ${gamepad.jumpButton}: schneller`);
    return true;
  }
  if (time > player.diveHintAt) {
    player.diveHintAt = time + DIVE_HINT;
    tellWhatToPress('Umschalttaste: tauchen', 'Blauer Pfeil: tauchen',
      `${gamepad.runButton}: tauchen`);
  }
  return false;
}

/** Moves her under water. command.forward: faster or slower, command.lifts: up or down. */
function swimUnderWater(seconds, command) {
  const { dive } = player;
  dive.nose = approach(dive.nose, command.lifts * DIVER_NOSE, seconds * 1.8);
  const fast = command.forward > 0 ? DIVER_FAST : 0;
  const wanted = lerp(DIVER_SPEED, fast, Math.abs(command.forward));
  player.speed = lerp(player.speed, wanted, Math.min(1, seconds * 2.5));
  player.heading -= command.right * DIVER_TURN * seconds;

  const way = Math.cos(dive.nose) * player.speed;
  let stepX = Math.sin(player.heading) * way;
  let stepZ = Math.cos(player.heading) * way;
  const river = riverAt(player.x, player.z);
  if (river !== null && river.distance < river.width / 2) {
    stepX += river.flowX * RIVER_PULL;
    stepZ += river.flowZ * RIVER_PULL;
  }
  walkStep(stepX * seconds, stepZ * seconds);
  keepNearIsland(player);

  const floor = Math.max(groundHeight(player.x, player.z),
    stoneBelow(player.x, player.y, player.z)) - DIVER_BELOW;
  const surface = waterLevel(player.x, player.z) - SWIM_DEPTH;
  player.y = Math.max(floor, player.y + Math.sin(dive.nose) * player.speed * seconds);
  player.stride += player.speed * seconds;
  if (player.y >= surface || surface - floor < 0.4) {
    player.dive = null;                                 // at the surface, or it is not deep here
    player.y = Math.max(floor, Math.min(player.y, surface));
  }
}

/** The camera dives with her: it does not look down from above the water. */
function sinkCamera(seconds) {
  view.under = approach(view.under, player.dive === null ? 0 : 1, seconds * 2.5);
  const { x, y, z } = view.place;
  if (view.under > 0) {
    view.place.y = lerp(y, Math.min(y, waterLevel(x, z) - 0.4), smoothstep(0, 1, view.under));
  }
}

/** Is the camera below the surface of water or lava? */
function isCameraUnder() {
  const { x, y, z } = camera.position;
  return player.cave === null && y < waterLevel(x, z);
}

/** Below the water the haze is thick and blue, and there is no sky. daylight: from 0 to 1. */
function hazeUnderWater(fog, daylight) {
  if (!isCameraUnder()) {
    return;
  }
  sky.material.uniforms.haze.value = 1;
  weather.userData.rain.visible = false;
  weather.userData.snow.visible = false;
  const { x, y, z } = camera.position;
  if (y < lavaLevel(x, z)) {
    fog.color.copy(LAVA_HAZE);
    fog.density = 0.25;
    return;
  }
  const deep = clamp((waterLevel(x, z) - y) / 25, 0, 1);
  fog.color.copy(WATER_HAZE[0]).lerp(WATER_HAZE[1], deep).multiplyScalar(lerp(0.3, 1, daylight));
  fog.density = lerp(0.03, 0.045, deep);
}
