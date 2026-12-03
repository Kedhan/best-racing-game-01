// The screenshot scenes behind ?shot=cover|start|nitro|finish. Each one
// plays the real rules forward from a fresh race, steered by a simple
// autopilot (aim at a point ahead on the racing line), so the frame is what
// a real race looks like and the same seed always gives the same frame.

import { STEP, TRACK_HALF } from './config.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY } from './render.js';

const COVER_SECONDS = 42;
const NITRO_LIMIT_SECONDS = 40;
const FINISH_LIMIT_SECONDS = 600;

/** Steer a car toward the racing line ahead, like the rivals do. */
function autopilot(track, car) {
  const look = car.speed * 0.55 + 120;
  const target = track.at(car.dist + look);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  let diff = (want - car.angle) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return { steer: Math.max(-1, Math.min(1, diff * 2.2)), throttle: 1, brake: 0 };
}

/** Run the race forward with every car on autopilot for `seconds`. */
function simulate(world, track, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const player = world.player();
    const drive = autopilot(track, player);
    world.step(STEP, drive, true);
    if (player.finished) break;
  }
}

/** The camera frame that fits the whole circuit, for the cover shot. */
function overviewCamera(track) {
  const b = track.bounds;
  const scale = Math.min(1280 / (b.maxX - b.minX), 720 / (b.maxY - b.minY)) * 0.97;
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, scale };
}

/**
 * Set `world` to the named scene and return the screen and camera to draw.
 * Any other name is the cover: the whole track, mid-race.
 */
export function stageShot(name, world, track) {
  world.reset();
  if (name === 'start') {
    const line = track.at(track.startDist);
    return {
      screen: SCREEN_COUNTDOWN,
      // Countdown 2 shows "1" with two red lights lit — the tensest beat
      // before GO. (Countdown 0 would show "3" with all three lights dark,
      // which reads as boulders sitting on the track.)
      countdown: 2,
      camera: { x: line.x + 260, y: line.y - 60, scale: 0.42 },
      best: 0,
    };
  }
  if (name === 'nitro') {
    // Drive until the player lights a boost pad mid-race, then freeze on
    // the flame. The first pad sits 300px past the grid and fires at ~0.7s,
    // which would stage the start, not a nitro moment — so only accept a
    // boost once the race is properly under way (pad 2, Canyon Straight).
    const limit = Math.floor(NITRO_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      const player = world.player();
      world.step(STEP, autopilot(track, player), true);
      if (player.nitroGlow > 0.6 && player.raceTime > 10) break;
    }
    const player = world.player();
    if (player.nitroGlow <= 0.05) {
      // Fallback: park the player on pad 2, boost lit, if the drive missed it.
      const pad = track.at(track.pads[1].dist);
      player.x = pad.x;
      player.y = pad.y;
      player.angle = Math.atan2(pad.ty, pad.tx);
      player.nitro = 1.2;
      player.nitroGlow = 1;
      player.speed = 560;
      player.lap = 2;
    }
    const car = world.player();
    return {
      screen: SCREEN_PLAY,
      countdown: 0,
      camera: { x: car.x + Math.cos(car.angle) * 240, y: car.y + Math.sin(car.angle) * 240, scale: 0.62 },
      best: 0,
    };
  }
  if (name === 'finish') {
    simulate(world, track, FINISH_LIMIT_SECONDS);
    const player = world.player();
    return {
      screen: SCREEN_OVER,
      countdown: 0,
      camera: { x: player.x + Math.cos(player.angle) * 200, y: player.y + Math.sin(player.angle) * 200, scale: 0.5 },
      best: player.finishMs,
    };
  }
  simulate(world, track, COVER_SECONDS);
  return {
    screen: SCREEN_PLAY,
    countdown: 0,
    camera: overviewCamera(track),
    best: 0,
  };
}

export { TRACK_HALF };
