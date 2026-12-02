// Neon Drift Circuit — shared constants: world size, track shape, car physics, race rules.
// The track is a closed loop defined by control points; track.js turns them into a sampled
// centreline. All speeds are px/s; the HUD converts to km/h with KMH_PER_PXS.
export const WORLD = { width: 2600, height: 1700 };
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const TRACK_HALF_WIDTH = 95;
export const SAMPLE_COUNT = 720;
export const KMH_PER_PXS = 0.55;

/** Control points of the circuit centreline, clockwise. Start/finish sits on the long straight. */
export const TRACK_POINTS = [
  [420, 320], [980, 230], [1560, 270], [2080, 380], [2290, 720], [2140, 1020],
  [2260, 1300], [1820, 1460], [1320, 1390], [900, 1520], [520, 1360], [310, 1010], [290, 620],
];

export const CAR = {
  length: 46,
  width: 22,
  /** px/s^2 of engine force on tarmac. */
  accel: 320,
  /** px/s^2 of braking force. */
  brake: 640,
  /** Top speed on tarmac, px/s. */
  topSpeed: 470,
  /** Top speed reversing, px/s. */
  reverseSpeed: 150,
  /** Steering authority, rad/s at full lock and moderate speed. */
  steerRate: 2.55,
  /** Lateral grip on tarmac (1/s): how fast sideways slide is scrubbed off. */
  gripRoad: 9,
  /** Lateral grip while drifting hard. Higher than the old 3.2: the slide stays
   *  controllable instead of throwing the car into the wall. */
  gripDrift: 5,
  /** Lateral grip on grass / runoff. */
  gripGrass: 5,
};

/** The four cars on the grid: name, colour, top-speed factor and AI skill. */
export const RACERS = [
  { name: 'YOU', color: '#ffcf3d', dark: '#c78d00', topSpeed: 1.0, skill: 1.0, isPlayer: true },
  { name: 'VEX', color: '#ff4d6d', dark: '#a3122e', topSpeed: 0.985, skill: 0.97, isPlayer: false },
  { name: 'NOVA', color: '#38b6ff', dark: '#0b5e8f', topSpeed: 0.97, skill: 0.94, isPlayer: false },
  { name: 'ORBIT', color: '#7dff5e', dark: '#2e8f1d', topSpeed: 0.955, skill: 0.91, isPlayer: false },
];

export const BEST_KEY = 'neon-drift-circuit-best-lap';
