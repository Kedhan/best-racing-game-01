// Ember Ridge Circuit — every tuning number, colour and track point in one
// place. The world is a fixed 3600x2400 logical area; the renderer scales it
// to the window, so no rule below depends on the screen size.

export const WORLD = { width: 3600, height: 2400 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** 3 laps, 4 cars: the player plus three rivals. */
export const LAPS = 3;
export const CAR_COUNT = 4;

/**
 * The centreline of Ember Ridge Circuit, a closed loop of control points the
 * track spline runs through. The shape is the game's signature: a horizontal
 * figure-eight with ONE crossing — the Ridge Bridge — so the whole circuit
 * is recognisable from a single screenshot. The long Canyon Straight runs
 * along the south in two halves, the Ridge Straight along the north, the
 * tight Sunset Hairpin caps the east end and the Ember Bend the west end.
 *
 * Order is the driving direction. Start/finish sits on the Canyon Straight
 * (west half), heading east. The loop crosses itself once, at (1800, 1200):
 * the south-west-to-north-east leg passes OVER the south-east-to-north-west
 * leg on the Ridge Bridge.
 */
export const CONTROL_POINTS = [
  { x: 900, y: 1750 }, // start/finish, Canyon Straight (west half)
  { x: 1500, y: 1750 },
  { x: 1800, y: 1200 }, // Ridge Bridge crossing, first pass (SW -> NE)
  { x: 2300, y: 850 }, // Ridge Straight
  { x: 3000, y: 850 },
  { x: 3300, y: 1050 }, // Sunset Hairpin entry
  { x: 3380, y: 1300 }, // hairpin apex, the tightest corner
  { x: 3300, y: 1550 }, // hairpin exit
  { x: 2900, y: 1720 }, // Canyon Straight (east half)
  { x: 2400, y: 1700 },
  { x: 1800, y: 1200 }, // Ridge Bridge crossing, second pass (SE -> NW)
  { x: 1300, y: 900 },
  { x: 800, y: 900 },
  { x: 520, y: 1150 }, // Ember Bend entry
  { x: 500, y: 1400 }, // west hairpin apex
  { x: 650, y: 1620 }, // exit
  { x: 1100, y: 1700 },
];

/** Half the drivable width of the asphalt, in world pixels. */
export const TRACK_HALF = 78;
/** How far past the asphalt a car may run before it counts as off-track. */
export const TRACK_EDGE = 12;

/** Nitro pads: world points on the Canyon Straight; each pad is a zone along the track. */
export const NITRO_PADS = [
  { x: 1200, y: 1750 },
  { x: 2650, y: 1715 },
];
export const NITRO_RADIUS = 110;
export const NITRO_MULT = 1.55;
export const NITRO_AFTERGLOW = 0.8;

export const CAR = {
  length: 48,
  width: 24,
  /** Top speed on asphalt, world pixels per second. */
  topSpeed: 640,
  accel: 430,
  brake: 760,
  reverseTop: 190,
  /** Steering rate at full lock, radians per second at top speed. */
  steer: 2.5,
  grip: 8.5,
};

/** Rival skill: top-speed factor and how far off the racing line each one sits. */
export const RIVALS = [
  { name: 'VEX', color: '#e8b13c', speed: 0.985, offset: -26 },
  { name: 'NOVA', color: '#4fc3f7', speed: 0.955, offset: 24 },
  { name: 'DUSK', color: '#c86dd7', speed: 0.925, offset: 0 },
];

export const PLAYER = { name: 'YOU', color: '#ff5a3c' };

/** The Ridge Bridge crossing point: the two legs of the figure-eight meet here. */
export const CROSS = { x: 1800, y: 1200 };

/** Corners named on the minimap (world point + short label). */
export const CORNERS = [
  { x: 3350, y: 1300, label: 'Sunset Hairpin' },
  { x: 2650, y: 850, label: 'Ridge Straight' },
  { x: 1800, y: 1200, label: 'Ridge Bridge' },
  { x: 510, y: 1400, label: 'Ember Bend' },
  { x: 2650, y: 1715, label: 'Canyon Straight' },
];

/** Dusk in the canyon: warm rock, orange light, a dark sky. */
export const PALETTE = {
  sky: '#241a2e',
  ground: '#3a2330',
  rockDark: '#2c1a26',
  rock: '#4a2c33',
  rockTop: '#6b453a',
  sand: '#8a5a44',
  asphalt: '#33313d',
  asphaltEdge: '#ffb347',
  asphaltLine: '#e8e0d0',
  rumble: '#f2f2f2',
  rumbleRed: '#d84a3a',
  grassTuft: '#7a5a3a',
  player: '#ff5a3c',
  text: '#fff3e0',
  muted: '#d8b49a',
  panel: 'rgba(24, 12, 22, 0.88)',
  hud: 'rgba(24, 12, 22, 0.72)',
  gold: '#ffc94d',
  nitro: '#ffb347',
  flame: '#ff7a1a',
  flameCore: '#ffe9a8',
  shadow: 'rgba(10, 4, 10, 0.45)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-ridge.best-ms';
