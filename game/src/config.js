// Kancil Cup — configuration: canvas, pitch, teams, match rules, tuning.
// Every number the game uses lives here so a balance change is one edit.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// HUD strip at the top; the stands wrap the pitch on the other three sides.
export const HUD_HEIGHT = 72;
export const STAND_TOP = 36;
export const STAND_SIDE = 36;
export const STAND_BOTTOM = 36;

// The pitch itself (playable rectangle) inside the stands.
export const PITCH = {
  left: STAND_SIDE,
  top: HUD_HEIGHT + STAND_TOP,
  right: CANVAS_WIDTH - STAND_SIDE,
  bottom: CANVAS_HEIGHT - STAND_BOTTOM,
};
PITCH.width = PITCH.right - PITCH.left;
PITCH.height = PITCH.bottom - PITCH.top;
PITCH.centerX = (PITCH.left + PITCH.right) / 2;
PITCH.centerY = (PITCH.top + PITCH.bottom) / 2;

// Goals sit on the left and right goal lines; the mouth is 116 px tall.
export const GOAL = {
  halfHeight: 58,
  depth: 22,
  postRadius: 5,
  crossbarHeight: 30, // a shot must be below this height to count
};

// Match rules: a 3-minute match, golden goal when level at full time.
export const MATCH = {
  durationSeconds: 180,
  goldenGoalSeconds: 30,
  goalCelebrationSeconds: 2.4,
  kickoffPauseSeconds: 0.9,
};

// The two fictional clubs. No real club names, no real kits.
export const TEAMS = [
  {
    id: 0,
    name: 'KANCIL FC',
    short: 'KCL',
    kit: '#e8501a', // kancil orange
    trim: '#ffffff',
    shorts: '#1c2733',
    attackRight: true,
    homeLabel: 'Home',
  },
  {
    id: 1,
    name: 'KOMODO UTD',
    short: 'KMD',
    kit: '#0e7c6b', // komodo teal
    trim: '#ffe14d',
    shorts: '#12291f',
    attackRight: false,
    homeLabel: 'Away',
  },
];

export const STADIUM_NAME = 'Stadion Rimba Raya';
export const COMPETITION_NAME = 'KANCIL CUP';

// Player tuning. Speeds are pixels per second; stamina is 0..100.
export const PLAYER = {
  radius: 13,
  walkSpeed: 185,
  sprintMultiplier: 1.55,
  dribbleSpeed: 168,
  accel: 1500,
  staminaDrainSprintPerSecond: 14,
  staminaDrainPressPerSecond: 12,
  staminaRegenPerSecond: 14,
  staminaRegenIdlePerSecond: 16,
  tackleCooldownSeconds: 0.8,
  tackleStealPerSecond: 0.9,
  tackleRange: 30,
  controlRadius: 20,
};

// Ball tuning: exponential friction while rolling, gravity while airborne.
export const BALL = {
  radius: 9,
  rollingFriction: 1.55,
  airFriction: 0.25,
  gravity: 980,
  bounceDamp: 0.42,
  passSpeed: 560,
  passLeadSeconds: 0.4,
  shootMinSpeed: 620,
  shootMaxSpeed: 880,
  shootElevationMin: 130,
  shootElevationMax: 300,
  maxSpeed: 900,
};

// AI tuning: decisions at 10 Hz, spread over frames.
export const AI = {
  decideHertz: 10,
  shootRange: 340,
  shootAngleCos: 0.35,
  pressDistance: 320,
  supportSpread: 90,
  keeperAdvance: 34,
  keeperDiveSpeed: 320,
  dribbleGoalDistance: 240,
};

// Crowd and effects.
export const CROWD = {
  rowsTop: 2,
  rowsBottom: 2,
  rowsSide: 3,
  dotGap: 13,
  celebrateSeconds: 3.5,
};

export const EFFECTS = {
  shakeOnHardShot: 5,
  shakeOnGoal: 9,
  shakeDecayPerSecond: 26,
  confettiCount: 130,
  trailLength: 12,
};
