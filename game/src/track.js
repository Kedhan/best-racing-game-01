// The track: a closed Catmull-Rom spline through the control points, sampled
// into a dense polyline the cars drive on. Everything about position on the
// track — distance along it, nearest point, checkpoints, the bridge crossing
// and the nitro pads — is answered from these samples, so the physics, the
// AI and the renderer all agree on where the road is.

import { CONTROL_POINTS, NITRO_PADS, NITRO_RADIUS, TRACK_HALF } from './config.js';

/** Samples per spline span; the loop samples to a few thousand points. */
const SAMPLES_PER_SPAN = 48;
/** Every Nth sample is a coarse lookup anchor. */
const COARSE_EVERY = 8;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function createTrack() {
  const points = CONTROL_POINTS;
  const count = points.length;
  const samples = [];
  for (let span = 0; span < count; span += 1) {
    const p0 = points[(span - 1 + count) % count];
    const p1 = points[span];
    const p2 = points[(span + 1) % count];
    const p3 = points[(span + 2) % count];
    for (let k = 0; k < SAMPLES_PER_SPAN; k += 1) {
      const at = catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SPAN);
      const prev = samples.length > 0 ? samples[samples.length - 1] : null;
      const dist = prev === null ? 0 : prev.dist + Math.hypot(at.x - prev.x, at.y - prev.y);
      samples.push({ x: at.x, y: at.y, dist });
    }
  }
  // Close the loop: the last sample connects back to the first.
  const length = samples[samples.length - 1].dist + Math.hypot(samples[0].x - samples[samples.length - 1].x, samples[0].y - samples[samples.length - 1].y);
  const total = samples.length;
  for (let i = 0; i < total; i += 1) {
    const next = samples[(i + 1) % total];
    const dx = next.x - samples[i].x;
    const dy = next.y - samples[i].y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
    // Outward normal (right of travel): the left edge of the road.
    samples[i].nx = -samples[i].ty;
    samples[i].ny = samples[i].tx;
  }

  // Coarse anchors for the nearest-sample search.
  const anchors = [];
  for (let i = 0; i < total; i += COARSE_EVERY) anchors.push(i);

  /** Index of the sample nearest (x, y). The search stays in a window
   * around `hint` (the caller's last index): the car moves at most a few
   * dozen pixels a step, so its next sample is nearby — and, crucially,
   * the OTHER leg at the bridge crossing, whose samples sit far away in
   * index space, can never be picked by mistake. Only when nothing in the
   * window is close (a fresh spawn) does it fall back to a global scan. */
  function nearestIndex(x, y, hint) {
    const WINDOW = 56;
    if (hint !== undefined) {
      let best = hint;
      let bestD = Infinity;
      for (let off = -WINDOW; off <= WINDOW; off += 1) {
        const i = (hint + off + total) % total;
        const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (bestD < 250 * 250) return best;
    }
    let best = 0;
    let bestD = Infinity;
    for (const a of anchors) {
      const d = (samples[a].x - x) ** 2 + (samples[a].y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    for (let off = -COARSE_EVERY; off <= COARSE_EVERY; off += 1) {
      const i = (best + off + total) % total;
      const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Distance along the track of the sample nearest (x, y), plus lateral offset. */
  function locate(x, y, hint) {
    const i = nearestIndex(x, y, hint);
    const s = samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const along = s.dist + dx * s.tx + dy * s.ty;
    const lateral = dx * s.nx + dy * s.ny;
    return { dist: ((along % length) + length) % length, lateral, index: i };
  }

  /** Sample at a distance along the track (wraps around the loop). */
  function at(dist) {
    const d = ((dist % length) + length) % length;
    let lo = 0;
    let hi = total - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].dist <= d) lo = mid;
      else hi = mid - 1;
    }
    return samples[lo];
  }

  // The Ridge Bridge: where the two legs of the figure-eight cross. The
  // crossing point is (1800, 1200); the leg that runs south-west to
  // north-east through it (tangent near -48 degrees) is the deck, the
  // south-east to north-west leg passes underneath. Found from the tangents,
  // not hardcoded, so it follows the spline.
  const CROSS = { x: 1800, y: 1200 };
  const BRIDGE_ANGLE = Math.atan2(-900, 800);
  const bridge = [];
  for (let i = 0; i < total; i += 1) {
    const s = samples[i];
    if (Math.hypot(s.x - CROSS.x, s.y - CROSS.y) > 300) continue;
    const tangent = Math.atan2(s.ty, s.tx);
    let diff = Math.abs(tangent - BRIDGE_ANGLE) % Math.PI;
    if (diff > Math.PI / 2) diff = Math.PI - diff;
    if (diff < 0.7) bridge.push(i);
  }
  const bridgeSet = new Set(bridge);

  /** True when the sample index sits on the bridge deck (drawn above). */
  function isBridge(index) {
    return bridgeSet.has(index);
  }

  // Nitro pads: the sample nearest each pad point, as a zone along the track.
  const pads = NITRO_PADS.map((pad) => {
    const i = nearestIndex(pad.x, pad.y);
    return { dist: samples[i].dist, radius: NITRO_RADIUS };
  });

  /** True when a track distance sits on a nitro pad. */
  function onPad(dist) {
    const d = ((dist % length) + length) % length;
    for (const pad of pads) {
      let diff = Math.abs(d - pad.dist);
      diff = Math.min(diff, length - diff);
      if (diff < pad.radius) return true;
    }
    return false;
  }

  /** Track distance of the start/finish line (sample 0, the first control point). */
  const startDist = 0;

  /** Bounds of the whole track, for the overview camera and the minimap. */
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x - TRACK_HALF);
    minY = Math.min(minY, s.y - TRACK_HALF);
    maxX = Math.max(maxX, s.x + TRACK_HALF);
    maxY = Math.max(maxY, s.y + TRACK_HALF);
  }

  return {
    samples,
    length,
    startDist,
    pads,
    bounds: { minX, minY, maxX, maxY },
    locate,
    at,
    isBridge,
    onPad,
    /** Distance between two track distances going forward around the loop. */
    forward(from, to) {
      return (((to - from) % length) + length) % length;
    },
  };
}
