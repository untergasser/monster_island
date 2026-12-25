/*
 * What one hears of the creatures: each kind has its own call, made of the building blocks in
 * sounds.js. Who is near calls now and then, one after the other, louder the nearer it is and from
 * its side. Who is hit cries out.
 */
'use strict';

const VOICE_REACH = 45;               // meters: so far one hears a creature ...
/** ... and these farther */
const FAR_CALLERS = { Flugsaurier: 140, Bossdrache: 250, 'T-Rex': 80, Dunkeldino: 60,
  Rumpelvogel: 70, Flammenwesen: 80 };
const CALL_PAUSE = [4, 11];           // seconds from one call of a creature to its next one
const VOICE_VOLUME = 0.6;
const CALL_GAP = 1.2;                 // seconds between two calls ...
const KIND_GAP = 4;                   // ... and between two calls of one kind

const calling = { quietUntil: 0, nextLook: 0, kindQuiet: {} };

/** A voice: a rough tone through two resonances, like a mouth. vowel: the two resonances. shake:
    so often a second the tone wavers, 0 not at all. */
function playVoice(out, start, { from, to = from, length, volume, vowel, shake = 0,
  attack = 0.05 }) {
  const tone = audio.context.createOscillator();
  tone.type = 'sawtooth';
  tone.frequency.setValueAtTime(from, start);
  tone.frequency.exponentialRampToValueAtTime(to, start + length);
  if (shake > 0) {
    const wobble = audio.context.createOscillator();
    wobble.frequency.value = shake;
    wobble.connect(makeGain(from * 0.08)).connect(tone.frequency);
    wobble.start(start);
    wobble.stop(start + length + 0.05);
  }
  const fade = makeFade(start, length, volume, attack);
  for (const resonance of vowel) {
    tone.connect(makeFilter('bandpass', resonance, 4)).connect(fade);
  }
  fade.connect(out);
  tone.start(start);
  tone.stop(start + length + 0.05);
}

/** Short dry clicks of noise, as of spider legs. */
function clicks(out, now, count, pitch) {
  for (let k = 0; k < count; k += 1) {
    playNoise(out, now + k * 0.06 + randomIn([0, 0.02]), { from: pitch * randomIn([0.8, 1.2]),
      q: 9, length: 0.025, volume: 2, attack: 0.002 });
  }
}

/** The call of every kind. pitch: higher when it is hit. */
const VOICES = {
  Flammenwesen(out, now, pitch) {                       // a whoosh of fire and crackles
    playNoise(out, now, { from: 350 * pitch, to: 1700 * pitch, q: 1.5, length: 0.7, volume: 0.8,
      attack: 0.25 });
    for (let k = 0; k < 7; k += 1) {
      playNoise(out, now + randomIn([0.1, 0.7]), { type: 'highpass', from: 3000, length: 0.03,
        volume: 0.5, attack: 0.002 });
    }
  },
  Blattmonster(out, now, pitch) {                       // a rustle and a giggle
    playNoise(out, now, { type: 'highpass', from: 3500, length: 0.4, volume: 0.25, attack: 0.1 });
    for (let k = 0; k < 5; k += 1) {
      playTone(out, now + 0.15 + k * 0.09, { from: (950 + 60 * k) * pitch, to: 720 * pitch,
        length: 0.07, volume: 0.5, wave: 'triangle' });
    }
  },
  Blitzmensch(out, now, pitch) {                        // it crackles and buzzes
    for (let k = 0; k < 9; k += 1) {
      playTone(out, now + k * 0.045, { from: randomIn([200, 1600]) * pitch, length: 0.035,
        volume: 0.25, wave: 'square', attack: 0.003 });
    }
    playNoise(out, now, { type: 'highpass', from: 4000, length: 0.45, volume: 0.35 });
  },
  Bossdrache(out, now, pitch) {                         // a mighty roar
    playVoice(out, now, { from: 95 * pitch, to: 55 * pitch, length: 2.4, volume: 2,
      vowel: [330, 800], shake: 17, attack: 0.3 });
    playNoise(out, now, { type: 'lowpass', from: 700, to: 150, length: 2.2, volume: 0.9,
      attack: 0.3, isSoft: true });
  },
  Dunkeldino(out, now, pitch) {                         // a low growl
    playVoice(out, now, { from: 78 * pitch, to: 62 * pitch, length: 1.3, volume: 1.8,
      vowel: [300, 700], shake: 28, attack: 0.2 });
  },
  'T-Rex'(out, now, pitch) {                            // a roar
    playVoice(out, now, { from: 150 * pitch, to: 75 * pitch, length: 1.6, volume: 1.6,
      vowel: [520, 1100], shake: 22, attack: 0.15 });
    playNoise(out, now, { from: 900, to: 300, length: 1.4, volume: 0.5, attack: 0.15 });
  },
  Sternmonster(out, now, pitch) {                       // it twinkles
    [880, 1320, 1760].forEach((tone, k) => {
      playTone(out, now + k * 0.14, { from: tone * pitch, length: 0.8, volume: 0.3 });
    });
  },
  Antennenmonster(out, now, pitch) {                    // it beeps up and down
    for (let k = 0; k < 6; k += 1) {
      playTone(out, now + k * 0.1, { from: (k % 2 === 0 ? 650 : 1100) * pitch,
        to: (k % 2 === 0 ? 900 : 750) * pitch, length: 0.09, volume: 0.35, wave: 'triangle' });
    }
  },
  Neandertaler(out, now, pitch) {                       // "uh ho!"
    playVoice(out, now, { from: 130 * pitch, to: 105 * pitch, length: 0.25, volume: 1.5,
      vowel: [600, 1050] });
    playVoice(out, now + 0.34, { from: 170 * pitch, to: 95 * pitch, length: 0.45, volume: 1.6,
      vowel: [450, 800] });
  },
  Puschel(out, now, pitch) {                            // it purrs, high
    playVoice(out, now, { from: 620 * pitch, to: 880 * pitch, length: 0.6, volume: 0.9,
      vowel: [1500, 2600], shake: 14, attack: 0.1 });
  },
  'Fleischfressende Pflanze'(out, now, pitch) {         // it slurps and snaps
    playNoise(out, now, { from: 300 * pitch, to: 1500 * pitch, q: 7, length: 0.5, volume: 1.1,
      attack: 0.3 });
    playNoise(out, now + 0.55, { type: 'highpass', from: 2000, length: 0.05, volume: 0.9,
      attack: 0.002 });
    playTone(out, now + 0.55, { from: 190, to: 60, length: 0.15, volume: 0.9 });
  },
  Spinne(out, now, pitch) {
    clicks(out, now, 8, 2500 * pitch);
  },
  Fledermaus(out, now, pitch) {                         // very high squeaks
    for (let k = 0; k < 4; k += 1) {
      playTone(out, now + k * 0.09, { from: 6200 * pitch, to: 4600 * pitch, length: 0.05,
        volume: 0.35 });
    }
  },
  Flugsaurier(out, now, pitch) {                        // a long screech
    playVoice(out, now, { from: 1350 * pitch, to: 620 * pitch, length: 0.95, volume: 1.2,
      vowel: [1500, 3000], shake: 24, attack: 0.08 });
  },
  Rumpelvogel(out, now, pitch) {                        // it squawks
    for (let k = 0; k < 2; k += 1) {
      playVoice(out, now + k * 0.28, { from: 520 * pitch, to: 340 * pitch, length: 0.22,
        volume: 1.2, vowel: [900, 1800], shake: 30 });
    }
  },
  Pferd(out, now, pitch) {                              // it neighs
    playVoice(out, now, { from: 950 * pitch, to: 340 * pitch, length: 1.1, volume: 0.9,
      vowel: [800, 1900], shake: 11 });
  },
  Meerschweinchen(out, now, pitch) {                    // "wiik, wiik, wiik"
    for (let k = 0; k < 3; k += 1) {
      playTone(out, now + k * 0.19, { from: 1200 * pitch, to: 2500 * pitch, length: 0.13,
        volume: 0.35, wave: 'triangle' });
    }
  },
  Oktopus(out, now) {
    bubbles(out, now);
  },
  Sepia(out, now, pitch) {                              // bubbles and a deep hum
    bubbles(out, now);
    playTone(out, now, { from: 130 * pitch, to: 90 * pitch, length: 0.9, volume: 0.6,
      attack: 0.2 });
  },
  Tinti(out, now, pitch) {                              // bubbles and a squirt
    bubbles(out, now);
    playNoise(out, now + 0.4, { from: 2000 * pitch, to: 400 * pitch, q: 3, length: 0.35,
      volume: 0.7 });
  },
  Mumie(out, now, pitch) {                              // "uuuoooh"
    playVoice(out, now, { from: 112 * pitch, to: 80 * pitch, length: 2.4, volume: 1.4,
      vowel: [400, 750], shake: 4, attack: 0.7 });
  },
};

/** A creature calls, if it is near enough to be heard. */
function callOut(creature, pitch) {
  const reach = FAR_CALLERS[creature.kind.name] ?? VOICE_REACH;
  const dx = creature.x - player.x;
  const dz = creature.z - player.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= reach) {
    return;
  }
  const closeness = 1 - distance / reach;
  // How far to the right of where the camera looks
  const right = distance < 0.5 ? 0
    : (dz * Math.sin(view.angle) - dx * Math.cos(view.angle)) / distance;
  const out = makeSpot(VOICE_VOLUME * (0.2 + 0.8 * closeness), right);
  VOICES[creature.kind.name](out, audio.context.currentTime + 0.02, pitch);
}

/** A creature that was hit cries out, see fight.js. */
function cryOut(creature) {
  if (isSoundOn() && VOICES[creature.kind.name] !== undefined) {
    callOut(creature, 1.35);
    creature.nextCall = audio.context.currentTime + randomIn(CALL_PAUSE);
  }
}

/** For every picture, from moveSounds(): of those that want to call, the nearest one does. */
function moveVoices(time) {
  if (!game.isRunning || time < calling.nextLook || time < calling.quietUntil) {
    return;
  }
  calling.nextLook = time + 0.25;
  let caller = null;
  let nearest = 1;
  for (const creature of creatures) {
    const { name } = creature.kind;
    if (VOICES[name] === undefined || creature.isSeen !== true || creature.fallen !== null
        || creature.isHidden === true || time < (calling.kindQuiet[name] ?? 0)) {
      continue;
    }
    const away = Math.hypot(creature.x - player.x, creature.z - player.z)
      / (FAR_CALLERS[name] ?? VOICE_REACH);
    if (away >= nearest) {
      continue;
    }
    // Who was not heard yet waits a moment, so that not all call at once
    creature.nextCall ??= time + randomIn([0, 5]);
    if (time >= creature.nextCall) {
      caller = creature;
      nearest = away;
    }
  }
  if (caller !== null) {
    callOut(caller, 1);
    // Her guinea pigs are always near: they are quiet longer
    caller.nextCall = time + randomIn(CALL_PAUSE) * (caller.pet === true ? 4 : 1);
    calling.kindQuiet[caller.kind.name] = time + KIND_GAP;
    calling.quietUntil = time + CALL_GAP;
  }
}
