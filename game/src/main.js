// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// countdown, play, paused and results.
//
// ?seed=N fixes the race. ?shot=cover|start|nitro|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, CAR, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Countdown: 3, 2, 1, then GO, each light about a second. */
const COUNTDOWN_LIGHTS = [0, 1, 2, 3];
const COUNTDOWN_STEP = 0.85;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const world = createWorld(track, createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

/** Test handle: the playtest reads live state through this, never the DOM. */
window.__ember = { world, track };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, track);
  let painted = 0;
  function paint() {
    renderer.draw(world, track, scene.screen, {
      dt: STEP,
      time: 1.2,
      best: scene.best,
      camera: scene.camera,
      countdown: scene.countdown ?? 0,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let countdownAt = 0;
  let racing = false;
  let wasNitro = false;
  let lastLap = 1;

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes, the laps and the finish.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset();
    accumulator = 0;
    countdownAt = 0;
    racing = false;
    wasNitro = false;
    lastLap = 1;
    screen = SCREEN_COUNTDOWN;
    announce('Ember Ridge Circuit. 3, 2, 1, go.');
  }

  function finishRace() {
    screen = SCREEN_OVER;
    const player = world.player();
    if (player.finishMs > 0 && (best === 0 || player.finishMs < best)) {
      best = player.finishMs;
      saveBest(best);
    }
    audio.finish();
    announce(`Finished P${player.place}. Total time ${player.finishMs} milliseconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER)) {
      audio.click();
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.unlock();
      audio.click();
      startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function drive() {
    return {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
    };
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      countdownAt += STEP;
      const light = Math.floor(countdownAt / COUNTDOWN_STEP);
      if (light >= COUNTDOWN_LIGHTS.length) {
        racing = true;
        screen = SCREEN_PLAY;
        announce('Go!');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const player = world.player();
    const events = world.step(STEP, drive(), racing);
    if (player.lap !== lastLap) {
      lastLap = player.lap;
      if (player.lap <= LAPS) audio.lap();
      announce(`Lap ${Math.min(player.lap, LAPS)} of ${LAPS}.`);
    }
    if (player.nitro > 0 && !wasNitro) audio.nitro(world.state.time);
    wasNitro = player.nitro > 0;
    if (events & EVENT_FINISH && player.finished) finishRace();
    else if (events & EVENT_LAP && player.lap > LAPS) finishRace();
    const top = Math.min(1, Math.abs(player.speed) / CAR.topSpeed);
    audio.engine(top, racing);
  }

  function camera() {
    const player = world.player();
    return {
      x: player.x + Math.cos(player.angle) * 260,
      y: player.y + Math.sin(player.angle) * 260,
      scale: 0.52,
    };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      audio.engine(0, false);
    }
    const light = screen === SCREEN_COUNTDOWN ? Math.min(3, Math.floor(countdownAt / COUNTDOWN_STEP)) : 0;
    renderer.draw(world, track, screen, {
      dt: STEP,
      time: now / 1000,
      best,
      camera: camera(),
      countdown: light,
    });
  }

  // Leaving the tab pauses a running game rather than letting rivals race on unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Ridge Circuit. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
