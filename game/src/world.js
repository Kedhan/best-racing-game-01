// The race itself, with no drawing and no browser in it: the cars, their
// physics, the three AI rivals, laps and checkpoints, nitro boosts and the
// finish. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens or
// sound. Nothing here allocates after createWorld returns.

import { CAR, CAR_COUNT, CROSS, LAPS, NITRO_AFTERGLOW, NITRO_MULT, PLAYER, RIVALS, STEP, TRACK_EDGE, TRACK_HALF } from './config.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_NITRO = 4;
export const EVENT_OFFTRACK = 8;

const CHECKPOINTS = [0.25, 0.5, 0.75];
/** How far ahead of the car the AI aims, in world pixels, per unit of speed. */
const AI_LOOKAHEAD = 0.55;
/** Rubber banding: rivals ease off when far ahead, push when far behind. */
const AI_RUBBER = 0.035;

function clamp(value, low, high) {
  return value < low ? low : value > high ? value : value;
}

function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createWorld(track, random) {
  const state = {
    cars: [],
    time: 0,
    finished: false,
    /** ms of the winner's total time, once anyone finishes. */
    winnerMs: 0,
    countdown: 0,
  };

  function placeOnGrid(car, slot) {
    // Grid slots: two rows behind the start line, player on pole. Cars face
    // the start line's direction of travel, not the approach span's.
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 70 + row * 95;
    const start = track.at(track.startDist - back);
    const line = track.at(track.startDist);
    car.x = start.x + start.nx * side * 42;
    car.y = start.y + start.ny * side * 42;
    car.angle = Math.atan2(line.ty, line.tx);
    car.speed = 0;
    // dist wraps around the loop (for lookups); progress is the unwrapped
    // distance along the track, negative on the grid behind the line, so lap
    // and checkpoint maths never sees a wrap jump at the start.
    car.dist = ((track.startDist - back) % track.length + track.length) % track.length;
    car.progress = track.startDist - back;
    car.lap = 1;
    car.checkpoint = 0;
    car.totalDist = car.progress;
    car.raceTime = 0;
    car.bestLapMs = 0;
    car.lapStart = 0;
    car.lastLapMs = 0;
    car.finished = false;
    car.finishMs = 0;
    car.nitro = 0;
    car.nitroGlow = 0;
    car.offTrack = false;
    car.skid = 0;
    car.wall = 0;
    car.sampleIndex = track.locate(car.x, car.y).index;
    car.onBridge = false;
  }

  function reset() {
    state.cars = [];
    state.time = 0;
    state.finished = false;
    state.winnerMs = 0;
    state.countdown = 0;
    const defs = [{ name: PLAYER.name, color: PLAYER.color, isPlayer: true, speed: 1, offset: 0 }];
    for (const rival of RIVALS) defs.push({ ...rival, isPlayer: false });
    for (let slot = 0; slot < CAR_COUNT; slot += 1) {
      const def = defs[slot];
      const car = {
        name: def.name,
        color: def.color,
        isPlayer: def.isPlayer,
        topFactor: def.speed,
        lineOffset: def.offset,
        x: 0,
        y: 0,
        angle: 0,
        speed: 0,
        dist: 0,
        lap: 1,
        checkpoint: 0,
        totalDist: 0,
        raceTime: 0,
        bestLapMs: 0,
        lapStart: 0,
        lastLapMs: 0,
        finished: false,
        finishMs: 0,
        nitro: 0,
        nitroGlow: 0,
        offTrack: false,
        skid: 0,
        wall: 0,
        place: slot + 1,
      };
      placeOnGrid(car, slot);
      state.cars.push(car);
    }
  }

  /** Where the car sits relative to the racing line, for the AI and the HUD. */
  function locateCar(car) {
    return track.locate(car.x, car.y, car.sampleIndex);
  }

  function aiDrive(car, dt) {
    // Aim at a point ahead on the racing line, eased toward the car's offset.
    const look = car.speed * AI_LOOKAHEAD + 120;
    const target = track.at(car.dist + look);
    const wantX = target.x + target.nx * car.lineOffset;
    const wantY = target.y + target.ny * car.lineOffset;
    const wantAngle = Math.atan2(wantY - car.y, wantX - car.x);
    const turn = clamp(angleDiff(car.angle, wantAngle) / (CAR.steer * dt), -1, 1);
    // Rubber band: chase the player when behind, ease off when ahead.
    const player = state.cars[0];
    const gap = player.totalDist - car.totalDist;
    const rubber = clamp(gap / 1200, -1, 1) * AI_RUBBER;
    return { steer: turn, throttle: 1, brake: 0, top: car.topFactor + rubber };
  }

  function driveCar(car, input, dt) {
    const top = CAR.topSpeed * (input.top ?? 1);
    const boost = car.nitro > 0 ? NITRO_MULT : 1;
    const wantTop = top * boost;
    if (input.throttle > 0) {
      car.speed += CAR.accel * dt;
      if (car.speed > wantTop) car.speed = Math.max(wantTop, car.speed - CAR.brake * 1.4 * dt);
    } else if (input.brake > 0) {
      car.speed -= CAR.brake * dt;
      if (car.speed < -CAR.reverseTop) car.speed = -CAR.reverseTop;
    } else {
      car.speed -= car.speed * 0.55 * dt;
      if (Math.abs(car.speed) < 4) car.speed = 0;
    }

    // Steering bites only while moving, and more at speed; hard steering at
    // speed leaves skid marks.
    const steerRate = CAR.steer * clamp(Math.abs(car.speed) / 260, 0, 1) * Math.sign(car.speed || 1);
    car.angle += input.steer * steerRate * dt;
    car.skid = Math.abs(input.steer) > 0.85 && Math.abs(car.speed) > 320 ? 1 : Math.max(0, car.skid - dt * 3);

    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;

    const loc = locateCar(car);
    car.sampleIndex = loc.index;
    car.onBridge = track.isBridge(loc.index);
    // Bridge rails: near the crossing the two legs run at different heights,
    // so a car on one leg cannot drive onto the other. Inside the crossing
    // zone the car is held to its own leg's corridor; everywhere else it is
    // free to run wide onto the sand.
    if (Math.hypot(car.x - CROSS.x, car.y - CROSS.y) < 380 && Math.abs(loc.lateral) > TRACK_HALF + 10) {
      const clamped = Math.max(-(TRACK_HALF + 10), Math.min(TRACK_HALF + 10, loc.lateral));
      const s = track.samples[loc.index];
      car.x = s.x + s.nx * clamped;
      car.y = s.y + s.ny * clamped;
    }
    const off = Math.abs(loc.lateral) > TRACK_HALF + TRACK_EDGE;
    if (off) {
      car.speed -= car.speed * 1.9 * dt;
      if (Math.abs(car.speed) > 240) car.speed = 240 * Math.sign(car.speed);
      car.offTrack = true;
    } else {
      car.offTrack = false;
    }
    car.dist = loc.dist;

    // Nitro: driving over a pad lights the boost; it lingers briefly after.
    if (track.onPad(car.dist) && !car.offTrack) {
      if (car.nitro <= 0) car.nitro = 1.2;
      car.nitroGlow = 1;
    }
    if (car.nitro > 0) car.nitro -= dt;
    if (car.nitroGlow > 0) car.nitroGlow = Math.max(0, car.nitroGlow - dt * 1.4);
    return off;
  }

  // Checkpoints and laps are judged on the car's unwrapped progress, never
  // on the wrapped distance: a wrap at the start line is a lap boundary,
  // not a jump across the checkpoints. A lap banks only when the car crossed
  // the line forward after passing all three checkpoints in order.
  function crossCheckpoints(car, prevProgress) {
    let events = 0;
    const prevFloor = Math.floor(prevProgress / track.length);
    const newFloor = Math.floor(car.progress / track.length);
    const frac = (p) => (((p % track.length) + track.length) % track.length) / track.length;
    const prevFrac = frac(prevProgress);
    const nowFrac = frac(car.progress);
    if (newFloor === prevFloor) {
      for (let c = car.checkpoint; c < CHECKPOINTS.length; c += 1) {
        const mark = CHECKPOINTS[c];
        if (prevFrac < mark && nowFrac >= mark) car.checkpoint = c + 1;
        else break;
      }
    } else if (newFloor > prevFloor) {
      if (car.lap === 1 && car.lapStart === 0 && car.checkpoint === 0 && newFloor === 0) {
        // First time over the line: the lap clock starts here, not on the grid.
        car.lapStart = car.raceTime;
      }
      if (car.checkpoint === CHECKPOINTS.length) {
        const lapMs = Math.round((car.raceTime - car.lapStart) * 1000);
        car.lastLapMs = lapMs;
        if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lapStart = car.raceTime;
        car.lap += 1;
        events |= EVENT_LAP;
        if (car.lap > LAPS && !car.finished) {
          car.finished = true;
          car.finishMs = Math.round(car.raceTime * 1000);
          events |= EVENT_FINISH;
        }
      }
      car.checkpoint = 0;
    } else {
      // Driven backwards across the line: the lap's checkpoints are lost.
      car.checkpoint = 0;
    }
    return events;
  }

  function sortPlaces() {
    const order = [...state.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishMs - b.finishMs;
      return b.totalDist - a.totalDist;
    });
    for (let i = 0; i < order.length; i += 1) order[i].place = i + 1;
  }

  /**
   * One fixed step. `drive` is the player's input {steer, throttle, brake}.
   * `racing` is false during the countdown: cars hold on the grid.
   */
  function step(dt, drive, racing) {
    let events = 0;
    if (!racing) {
      state.countdown += dt;
      return events;
    }
    state.time += dt;
    for (const car of state.cars) {
      if (car.finished) continue;
      car.raceTime += dt;
      const prevDist = car.dist;
      const prevProgress = car.progress;
      const input = car.isPlayer ? drive : aiDrive(car, dt);
      const wasOff = car.offTrack;
      if (driveCar(car, input, dt) && !wasOff) events |= EVENT_OFFTRACK;
      if (car.nitro > 0 && car.nitroGlow > 0.95) events |= EVENT_NITRO;
      // Unwrapped progress: the signed forward distance around the loop
      // since the grid. The delta is the shortest way around the wrap, so
      // a step backwards (or a noisy nearest-sample jump) can never read
      // as a lap's worth of forward travel; it is clamped to what a car
      // can cover in one step plus a collision shove.
      let delta = car.dist - prevDist;
      if (delta > track.length / 2) delta -= track.length;
      if (delta < -track.length / 2) delta += track.length;
      car.progress += Math.max(-60, Math.min(60, delta));
      car.totalDist = car.progress;
      events |= crossCheckpoints(car, prevProgress);
    }
    // Soft car-to-car push: overlapping cars slide apart, no damage.
    for (let i = 0; i < state.cars.length; i += 1) {
      for (let j = i + 1; j < state.cars.length; j += 1) {
        const a = state.cars[i];
        const b = state.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = CAR.length * 0.82;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
    sortPlaces();
    const winner = state.cars.find((car) => car.finished);
    if (winner !== undefined && !state.finished) {
      state.finished = true;
      state.winnerMs = winner.finishMs;
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    locateCar,
    /** The player's car, for the HUD and the camera. */
    player() {
      return state.cars[0];
    },
    /** Speed of a car in km/h, for the speed readout. */
    kmh(car) {
      return Math.round(Math.abs(car.speed) * 0.36);
    },
  };
}
