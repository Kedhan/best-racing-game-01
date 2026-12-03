// Drawing only: the world's state and the current screen in, pixels out.
// The 3600x2400 world is drawn through a camera (follow, overview or
// fixed). The look is 2D gameplay with 2.5D depth cues: drop shadows under
// the cars, canyon walls with a lit rim, warm dusk light on the track edges,
// skid marks, dust and nitro flames — so the top-down view never reads flat.

import { CAR, CORNERS, FONT, LAPS, PALETTE, TRACK_HALF, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Canyon dressing, placed once from a fixed seed so every run looks the same. */
const BOULDERS = 90;
const TUFTS = 130;

export function formatMs(ms) {
  if (ms === 0 || ms === undefined) return '--:--.---';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, dpr: 1 };
  const decor = (() => {
    const rand = createRandom(20261203);
    const boulders = [];
    const tufts = [];
    for (let i = 0; i < BOULDERS; i += 1) {
      boulders.push({ x: rand() * WORLD.width, y: rand() * WORLD.height, r: 14 + rand() * 42 });
    }
    for (let i = 0; i < TUFTS; i += 1) {
      tufts.push({ x: rand() * WORLD.width, y: rand() * WORLD.height, r: 3 + rand() * 6 });
    }
    return { boulders, tufts };
  })();
  const skids = [];
  const dust = [];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    view.dpr = ratio;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.fillText(value, x, y);
  }

  function strokeSamples(samples, width, color, join) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineJoin = join ?? 'round';
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i < samples.length; i += 1) context.lineTo(samples[i].x, samples[i].y);
    context.closePath();
    context.stroke();
  }

  function drawGround(track, time) {
    // Keep the dressing off the road: boulders and tufts whose centre falls
    // on or just beside the asphalt are dropped on first sight of the track.
    if (!decor.filtered) {
      decor.filtered = true;
      decor.boulders = decor.boulders.filter((b) => Math.abs(track.locate(b.x, b.y).lateral) > TRACK_HALF + 70);
      decor.tufts = decor.tufts.filter((t) => Math.abs(track.locate(t.x, t.y).lateral) > TRACK_HALF + 20);
    }
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, 0, WORLD.width, WORLD.height);
    // Canyon walls: layered bands around the road read as rock receding from
    // the asphalt, the lighter rim catching the dusk light.
    strokeSamples(track.samples, TRACK_HALF * 2 + 320, PALETTE.rockDark);
    strokeSamples(track.samples, TRACK_HALF * 2 + 170, PALETTE.rock);
    context.save();
    context.translate(-16, -20);
    strokeSamples(track.samples, TRACK_HALF * 2 + 170, PALETTE.rockTop);
    context.restore();
    for (const b of decor.boulders) {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.rockTop;
      context.beginPath();
      context.arc(b.x - b.r * 0.25, b.y - b.r * 0.3, b.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }
    for (const t of decor.tufts) {
      context.fillStyle = PALETTE.grassTuft;
      context.beginPath();
      context.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      context.fill();
    }
    void time;
  }

  function drawAsphalt(track) {
    strokeSamples(track.samples, TRACK_HALF * 2, PALETTE.asphalt);
    // Warm dusk light on the track edges.
    strokeSamples(track.samples, TRACK_HALF * 2 + 6, PALETTE.asphaltEdge);
    strokeSamples(track.samples, TRACK_HALF * 2, PALETTE.asphalt);
    // Rumble strips: alternating red and white dashes along both edges.
    const step = 6;
    for (let i = 0; i < track.samples.length - step; i += step) {
      const s = track.samples[i];
      const e = track.samples[Math.min(i + step - 1, track.samples.length - 1)];
      const red = Math.floor(i / step) % 2 === 0;
      context.strokeStyle = red ? PALETTE.rumbleRed : PALETTE.rumble;
      context.lineWidth = 10;
      context.beginPath();
      context.moveTo(s.x + s.nx * (TRACK_HALF - 2), s.y + s.ny * (TRACK_HALF - 2));
      context.lineTo(e.x + e.nx * (TRACK_HALF - 2), e.y + e.ny * (TRACK_HALF - 2));
      context.stroke();
      context.beginPath();
      context.moveTo(s.x - s.nx * (TRACK_HALF - 2), s.y - s.ny * (TRACK_HALF - 2));
      context.lineTo(e.x - e.nx * (TRACK_HALF - 2), e.y - e.ny * (TRACK_HALF - 2));
      context.stroke();
    }
    // Centre dashed line.
    context.strokeStyle = PALETTE.asphaltLine;
    context.lineWidth = 4;
    context.setLineDash([26, 30]);
    context.beginPath();
    context.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i < track.samples.length; i += 1) context.lineTo(track.samples[i].x, track.samples[i].y);
    context.closePath();
    context.stroke();
    context.setLineDash([]);
  }

  function drawStartLine(track) {
    const s = track.samples[0];
    const cols = 8;
    const rows = 2;
    const cell = (TRACK_HALF * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const across = -TRACK_HALF + c * cell;
        const along = r * 11 - 11;
        const x = s.x + s.tx * along + s.nx * across;
        const y = s.y + s.ty * along + s.ny * across;
        context.fillStyle = (r + c) % 2 === 0 ? '#f2f2f2' : '#14141a';
        context.save();
        context.translate(x, y);
        context.rotate(Math.atan2(s.ty, s.tx));
        context.fillRect(0, 0, 11, cell);
        context.restore();
      }
    }
  }

  function drawPads(track, time) {
    const pulse = 0.55 + 0.35 * Math.sin(time * 4);
    for (const pad of track.pads) {
      const s = track.at(pad.dist);
      context.save();
      context.translate(s.x, s.y);
      context.rotate(Math.atan2(s.ty, s.tx));
      context.globalAlpha = pulse;
      context.fillStyle = PALETTE.nitro;
      for (let k = -1; k <= 1; k += 1) {
        context.beginPath();
        context.moveTo(-34 + k * 44, -26);
        context.lineTo(-8 + k * 44, 0);
        context.lineTo(-34 + k * 44, 26);
        context.lineTo(-22 + k * 44, 0);
        context.closePath();
        context.fill();
      }
      context.restore();
    }
    context.globalAlpha = 1;
  }

  function drawBridge(track) {
    // The underpass darkens where the bridge crosses it; the deck is drawn
    // over the road with rails, so the crossing reads at a glance.
    const bridgeIdx = [];
    for (let i = 0; i < track.samples.length; i += 1) if (track.isBridge(i)) bridgeIdx.push(i);
    if (bridgeIdx.length === 0) return;
    const first = track.samples[bridgeIdx[0]];
    const last = track.samples[bridgeIdx[bridgeIdx.length - 1]];
    context.fillStyle = PALETTE.shadow;
    context.save();
    context.translate(14, 18);
    context.strokeStyle = PALETTE.shadow;
    context.lineWidth = TRACK_HALF * 2 + 30;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(first.x, first.y);
    context.lineTo(last.x, last.y);
    context.stroke();
    context.restore();
    const deck = bridgeIdx.map((i) => track.samples[i]);
    strokeSamples(deck, TRACK_HALF * 2 + 16, '#5a3a2e');
    strokeSamples(deck, TRACK_HALF * 2, PALETTE.asphalt);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 5;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(deck[0].x + deck[0].nx * side * (TRACK_HALF + 6), deck[0].y + deck[0].ny * side * (TRACK_HALF + 6));
      for (let i = 1; i < deck.length; i += 1) {
        context.lineTo(deck[i].x + deck[i].nx * side * (TRACK_HALF + 6), deck[i].y + deck[i].ny * side * (TRACK_HALF + 6));
      }
      context.stroke();
    }
  }

  function drawSkids(dt) {
    for (let i = skids.length - 1; i >= 0; i -= 1) {
      const m = skids[i];
      m.life -= dt * 0.25;
      if (m.life <= 0) {
        skids.splice(i, 1);
        continue;
      }
      context.fillStyle = `rgba(12, 8, 12, ${0.5 * m.life})`;
      context.save();
      context.translate(m.x, m.y);
      context.rotate(m.angle);
      context.fillRect(-14, -3, 28, 6);
      context.restore();
    }
  }

  function drawDust(dt) {
    for (let i = dust.length - 1; i >= 0; i -= 1) {
      const p = dust[i];
      p.life -= dt * 0.9;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += dt * 22;
      if (p.life <= 0) {
        dust.splice(i, 1);
        continue;
      }
      context.fillStyle = `rgba(190, 150, 110, ${0.35 * p.life})`;
      context.beginPath();
      context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCar(car, track, dt) {
    const onBridge = !!car.onBridge;
    // Drop shadow: offset down-right, so the car sits above the road.
    context.fillStyle = PALETTE.shadow;
    context.save();
    context.translate(car.x + 9, car.y + 12);
    context.rotate(car.angle);
    context.beginPath();
    context.ellipse(0, 0, CAR.length / 2 + 2, CAR.width / 2 + 2, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Nitro flame: a long three-layer cone behind the car — a soft outer
    // glow, the orange flame, and a white-hot core — plus a bright exhaust
    // bloom, so a boost reads at a glance even in a still screenshot.
    if (car.nitroGlow > 0.05) {
      const glow = Math.min(1, car.nitroGlow);
      const flick = 0.8 + Math.random() * 0.45;
      const rear = -CAR.length / 2;
      // Outer glow cone.
      context.fillStyle = `rgba(255, 122, 26, ${0.32 * glow})`;
      context.beginPath();
      context.moveTo(rear, -20);
      context.lineTo(rear - 118 * flick, 0);
      context.lineTo(rear, 20);
      context.closePath();
      context.fill();
      // Main flame.
      context.fillStyle = PALETTE.flame;
      context.globalAlpha = glow * 0.95;
      context.beginPath();
      context.moveTo(rear, -12);
      context.lineTo(rear - 86 * flick, 0);
      context.lineTo(rear, 12);
      context.closePath();
      context.fill();
      // White-hot core.
      context.fillStyle = PALETTE.flameCore;
      context.beginPath();
      context.moveTo(rear, -6);
      context.lineTo(rear - 56 * flick, 0);
      context.lineTo(rear, 6);
      context.closePath();
      context.fill();
      // Exhaust bloom.
      context.globalAlpha = 0.55 * glow;
      context.fillStyle = '#ffb450';
      context.beginPath();
      context.arc(rear, 0, 11, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
    }
    // Body: a rounded wedge with a nose, a roof and a racing stripe.
    context.fillStyle = car.color;
    context.beginPath();
    context.moveTo(CAR.length / 2, 0);
    context.lineTo(CAR.length / 2 - 10, -CAR.width / 2);
    context.lineTo(-CAR.length / 2 + 6, -CAR.width / 2);
    context.lineTo(-CAR.length / 2, 0);
    context.lineTo(-CAR.length / 2 + 6, CAR.width / 2);
    context.lineTo(CAR.length / 2 - 10, CAR.width / 2);
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(20, 16, 28, 0.85)';
    context.fillRect(-6, -CAR.width / 2 + 4, 16, CAR.width - 8);
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    context.fillRect(-CAR.length / 2 + 2, -3, 6, 6);
    if (car.isPlayer) {
      context.fillStyle = '#fff3e0';
      context.beginPath();
      context.arc(2, 0, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#14141a';
      context.font = `bold 9px ${FONT}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('1', 2, 0.5);
      context.textBaseline = 'alphabetic';
    }
    context.restore();
    void onBridge;
    void dt;
  }

  // Speed streaks radiate from the player's car while boosting — centred on
  // the car (not the frame), longer and brighter than the first pass, so
  // the rush of a nitro run reads in a still frame.
  function drawSpeedLines(player, cam) {
    if (player.nitroGlow <= 0.05) return;
    const cx = VIEW.width / 2 + (player.x - cam.x) * cam.scale;
    const cy = VIEW.height / 2 + (player.y - cam.y) * cam.scale;
    context.save();
    context.strokeStyle = `rgba(255, 240, 200, ${0.62 * player.nitroGlow})`;
    context.lineWidth = 4;
    context.lineCap = 'round';
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * Math.PI * 2 + 0.31;
      const r0 = 110 + (i % 3) * 45;
      const r1 = r0 + 120 + Math.random() * 140;
      context.beginPath();
      context.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      context.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      context.stroke();
    }
    context.restore();
  }

  function drawHud(world, track, best) {
    const player = world.player();
    context.textBaseline = 'top';
    // Top-left: lap and position, big enough to read in a screenshot.
    context.fillStyle = PALETTE.hud;
    context.fillRect(16, 14, 250, 108);
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 24, 44, PALETTE.text, 'left', 'bold');
    text(`P${player.place}`, 30, 72, 34, player.place === 1 ? PALETTE.gold : PALETTE.text, 'left', 'bold');
    text(`BEST ${formatMs(player.bestLapMs)}`, 150, 80, 20, PALETTE.muted, 'left');
    // Top-centre: the speed readout.
    context.fillStyle = PALETTE.hud;
    context.fillRect(VIEW.width / 2 - 130, 14, 260, 92);
    text(`${world.kmh(player)}`, VIEW.width / 2 - 8, 22, 56, PALETTE.text, 'right', 'bold');
    text('km/h', VIEW.width / 2 + 4, 52, 24, PALETTE.muted, 'left');
    // Top-right: the minimap, with named corners.
    const map = { x: VIEW.width - 246, y: 14, w: 230, h: 150 };
    context.fillStyle = PALETTE.hud;
    context.fillRect(map.x, map.y, map.w, map.h);
    const b = track.bounds;
    const sx = map.w / (b.maxX - b.minX);
    const sy = map.h / (b.maxY - b.minY);
    const s = Math.min(sx, sy) * 0.92;
    const ox = map.x + (map.w - (b.maxX - b.minX) * s) / 2;
    const oy = map.y + (map.h - (b.maxY - b.minY) * s) / 2;
    const mx = (x) => ox + (x - b.minX) * s;
    const my = (y) => oy + (y - b.minY) * s;
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(mx(track.samples[0].x), my(track.samples[0].y));
    for (let i = 1; i < track.samples.length; i += 1) context.lineTo(mx(track.samples[i].x), my(track.samples[i].y));
    context.closePath();
    context.stroke();
    context.font = `11px ${FONT}`;
    context.fillStyle = PALETTE.muted;
    for (const corner of CORNERS) {
      if (corner.label === 'Ridge Straight' || corner.label === 'Ember Bend') continue;
      // Labels on the map's right half are right-aligned so they never run
      // off the canvas edge; the rest read left from their dot. The two
      // labels near the crossing are staggered vertically so they cannot
      // print on top of each other.
      const dx = mx(corner.x);
      const dy = corner.label === 'Ridge Bridge' ? -4 : 16;
      if (dx > map.x + map.w * 0.6) {
        context.textAlign = 'right';
        context.fillText(corner.label, dx - 6, my(corner.y) + dy);
      } else {
        context.textAlign = 'left';
        context.fillText(corner.label, dx + 6, my(corner.y) + dy);
      }
    }
    for (const car of world.state.cars) {
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(mx(car.x), my(car.y), car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      context.fill();
      if (car.isPlayer) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(mx(car.x), my(car.y), 8, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // Bottom-left: lap times. Bottom-right: controls.
    context.fillStyle = PALETTE.hud;
    context.fillRect(16, VIEW.height - 58, 250, 44);
    text(`LAST ${formatMs(player.lastLapMs)}`, 30, VIEW.height - 48, 20, PALETTE.text, 'left');
    text(`TOTAL ${formatMs(Math.round(player.raceTime * 1000))}`, 30, VIEW.height - 26, 20, PALETTE.muted, 'left');
    text('Arrows / WASD drive · P pause · R restart · M mute', VIEW.width - 16, VIEW.height - 30, 16, PALETTE.muted, 'right');
    void best;
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const height = 150 + lines.length * 36;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 74, 52, PALETTE.text, 'center', 'bold');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 128 + i * 36, 22, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 34, 24, PALETTE.gold, 'center');
  }

  // The start lights live in a dark gantry panel with a gold rim — a piece
  // of race UI, never loose discs on the asphalt (the first pass drew three
  // bare 26px circles that read as red boulders sitting on the track).
  function drawCountdown(number) {
    context.textBaseline = 'alphabetic';
    const labels = ['3', '2', '1', 'GO!'];
    const label = labels[Math.max(0, Math.min(3, number))];
    const panel = { x: VIEW.width / 2 - 150, y: VIEW.height / 2 - 150, w: 300, h: 150 };
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(panel.x, panel.y, panel.w, panel.h, 14);
    context.fill();
    context.stroke();
    text(label, VIEW.width / 2, panel.y + 88, 88, number === 3 ? '#7dff6a' : PALETTE.text, 'center', 'bold');
    for (let i = 0; i < 3; i += 1) {
      const lx = VIEW.width / 2 - 56 + i * 56;
      const ly = panel.y + panel.h - 26;
      const lit = number > i;
      const green = number === 3;
      // Dark housing ring first, then the lamp with a glow when lit.
      context.fillStyle = '#1a0e14';
      context.beginPath();
      context.arc(lx, ly, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = lit ? '#ff3b30' : (green ? '#7dff6a' : '#3a2a30');
      if (lit || green) {
        context.shadowColor = lit ? '#ff3b30' : '#7dff6a';
        context.shadowBlur = 14;
      }
      context.beginPath();
      context.arc(lx, ly, 11, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
    }
  }

  /** Paint one frame. `ui` carries the camera, the clock and the screen extras. */
  function draw(world, track, screen, ui) {
    const dt = ui.dt;
    // Camera: follow the player, or the fixed frame the caller staged.
    const cam = ui.camera;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.sky;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = cam.scale * view.scale;
    // Centre the camera point in the VIEW rect on the canvas: the camera
    // point is the frame's centre, not (VIEW/2 * scale) from the corner.
    context.setTransform(scale, 0, 0, scale, view.x + (VIEW.width * view.scale) / 2 - cam.x * scale, view.y + (VIEW.height * view.scale) / 2 - cam.y * scale);

    drawGround(track, ui.time);
    drawAsphalt(track);
    drawStartLine(track);
    drawPads(track, ui.time);
    drawBridge(track);
    drawSkids(dt);

    // Fresh skid and dust marks from this frame's driving.
    for (const car of world.state.cars) {
      if (car.skid > 0 && skids.length < 420) {
        const back = CAR.length / 2 - 6;
        const bx = car.x - Math.cos(car.angle) * back;
        const by = car.y - Math.sin(car.angle) * back;
        skids.push({ x: bx, y: by, angle: car.angle, life: 1 });
      }
      if (car.offTrack && Math.abs(car.speed) > 120 && dust.length < 220) {
        dust.push({
          x: car.x - Math.cos(car.angle) * 20 + (Math.random() - 0.5) * 20,
          y: car.y - Math.sin(car.angle) * 20 + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 30,
          vy: (Math.random() - 0.5) * 30,
          r: 6,
          life: 1,
        });
      }
    }
    drawDust(dt);

    // Cars off the bridge first, then cars on it, so the deck reads as above.
    for (const pass of [false, true]) {
      for (const car of world.state.cars) {
        const onBridge = !!car.onBridge;
        if (onBridge === pass) drawCar(car, track, dt);
      }
    }

    // Back to screen space for HUD and panels.
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawHud(world, track, ui.best);
      drawPanel('EMBER RIDGE CIRCUIT', ['A desert-canyon sprint at dusk. 3 laps, 4 cars, nitro on the Canyon Straight.', 'Drive with ← → ↑ ↓ or WASD.  P pauses, R restarts, M mutes.', `Best total ${formatMs(ui.best)}`], 'Press Space or click to race');
      return;
    }
    drawHud(world, track, ui.best);
    drawSpeedLines(world.player(), ui.camera);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(ui.countdown);
    else if (screen === SCREEN_PAUSED) drawPanel('Paused', ['The canyon waits.'], 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      const player = world.player();
      const rows = [...world.state.cars]
        .sort((a, b) => a.place - b.place)
        .map((car) => `P${car.place}  ${car.name}   ${car.finished ? formatMs(car.finishMs) : `LAP ${Math.min(car.lap, LAPS)}/${LAPS}`}${car.isPlayer ? '  ← YOU' : ''}`);
      drawPanel(player.place === 1 ? 'YOU WIN THE RIDGE!' : `FINISH — P${player.place}`, rows, 'Press Space or click to race again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
