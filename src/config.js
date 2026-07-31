// Barnyard Brawler — Desktop Edition
// The ONLY place tuning numbers live. Nothing in the fight or render layers
// may define a tuning value inline (tech-plan.md §13).

export const TITLE = 'Barnyard Brawler';
export const EDITION = 'Desktop Edition';
export const VERSION = '1.0.0';

// ---------------------------------------------------------------- rendering
export const VIEW_W = 1536;
export const VIEW_H = 864;
export const GROUND_Y = 700;
export const MAX_DPR = 2;

// ---------------------------------------------------------------- simulation
export const STEP_MS = 1000 / 60;      // fixed 60 Hz simulation tick
export const MAX_CATCHUP_STEPS = 5;    // spiral-of-death guard

// ---------------------------------------------------------------- match flow
export const ROUNDS_TO_WIN = 2;
export const MAX_ROUNDS = 5;           // best-of-3 can extend on draws
export const ROUND_COUNT_START = 99;
export const COUNT_MS = 600;           // one timer count = 600 ms (~59 s round)
export const ROUND_INTRO_FRAMES = 96;  // "READY / BRAWL!" before control unlocks
export const ROUND_OUTRO_FRAMES = 150; // KO freeze before the result banner
export const KO_SLOWMO_FRAMES = 48;
export const KO_SLOWMO_SCALE = 0.28;

// ---------------------------------------------------------------- meter
export const METER_MAX = 100;
export const METER_PER_DAMAGE_DEALT = 0.22;
export const METER_PER_DAMAGE_TAKEN = 0.14;
export const METER_ON_BLOCK = 4;
export const METER_ON_WHIFFED_SPECIAL = 6;

// ---------------------------------------------------------------- combat
export const HITSTUN = { light: 14, heavy: 20, special: 24, super: 28 };
export const BLOCKSTUN = { light: 9, heavy: 13, special: 16, super: 18 };
export const HITSTOP = { light: 3, heavy: 5, special: 7, throw: 10, super: 10 };
export const CHIP_RATIO = { light: 0, heavy: 0, special: 0.12, super: 0.10 };
export const COUNTER_HIT_MULT = 1.25;
export const ARMOR_CHIP_RATIO = 0.55;    // share of a hit an armored move still eats
export const COUNTER_HIT_EXTRA_STUN = 6;

export const SCALING = [1.0, 0.9, 0.8, 0.7, 0.6];   // index = hits already landed
export const COMBO_BANNERS = [
  { hits: 8, text: 'BARN BURNER!' },
  { hits: 5, text: 'TIDY!' },
  { hits: 3, text: 'NICE!' },
];

export const KNOCKDOWN_GROUND_FRAMES = 26;
export const WAKEUP_FRAMES = 20;         // fully invulnerable
export const KNOCKDOWN_FALL_PUSH = 260;

// ---------------------------------------------------------------- throws
export const THROW = {
  range: 76, startup: 6, active: 3, recovery: 18,
  damage: 110, techWindow: 8, launch: 420, hitstop: HITSTOP.throw,
};

// ---------------------------------------------------------------- movement
export const DASH = { tapWindow: 14, frames: 18, speed: 620, friction: 0.86 };
export const PUSHOUT_RATE = 0.5;         // share of overlap each fighter absorbs
export const MAX_SEPARATION = 1180;      // soft leash so nobody leaves frame
export const WALK_ACCEL = 0.55;          // fraction of walkSpeed gained per frame

// ---------------------------------------------------------------- input
export const INPUT_BUFFER_FRAMES = 8;
export const GAMEPAD_DEADZONE = 0.35;

// ---------------------------------------------------------------- camera
export const CAMERA = {
  zoomFar: 1.10, zoomNear: 1.18, nearDistance: 240, farDistance: 900,
  smooth: 0.12, zoomSmooth: 0.06,
};
export const SHAKE = { cap: 8, decayMs: 300 };

// ---------------------------------------------------------------- fx
export const PARTICLE_CAP = 320;
export const FX_CAP = 24;

// ---------------------------------------------------------------- ai
export const AI = {
  stroll: {
    key: 'stroll', label: 'Sunday Stroll',
    blurb: 'Friendly. Blocks sometimes, punishes rarely.',
    reactionFrames: 22, blockRate: 0.30, punishRate: 0.15, comboDepth: 1,
    meterUse: 0.15, aggression: 0.55, throwRate: 0.06, whiffRate: 0.30,
  },
  fair: {
    key: 'fair', label: 'County Fair',
    blurb: 'Competent. Blocks well and takes its turns.',
    reactionFrames: 14, blockRate: 0.62, punishRate: 0.45, comboDepth: 3,
    meterUse: 0.55, aggression: 0.85, throwRate: 0.14, whiffRate: 0.14,
  },
  blueribbon: {
    key: 'blueribbon', label: 'Blue Ribbon',
    blurb: 'The county champion. Reads you and does not miss.',
    reactionFrames: 8, blockRate: 0.85, punishRate: 0.75, comboDepth: 4,
    meterUse: 0.90, aggression: 1.0, throwRate: 0.22, whiffRate: 0.05,
  },
};
export const AI_ORDER = ['stroll', 'fair', 'blueribbon'];
// Difficulty ramps within a match, per round index (0-based).
export const AI_ROUND_AGGRESSION = [1.0, 1.15, 1.3];
export const AI_ROUND_REACTION_BONUS = [0, -2, -4];

// ---------------------------------------------------------------- palette
export const PALETTE = {
  gold: '#F2C14E', green: '#8FB339', holler: '#3E5C3A', red: '#C1502E',
  denim: '#5B7B9A', linen: '#F5EBD8', loam: '#2A2118',
};
export const P1_COLOR = PALETTE.gold;
export const P2_COLOR = PALETTE.red;

// ---------------------------------------------------------------- audio
export const AUDIO_DEFAULTS = { master: 0.8, sfx: 0.9, music: 0.5, muted: false };

// ---------------------------------------------------------------- storage
export const STORAGE_KEYS = {
  bindings: 'bb.bindings.v1',
  audio: 'bb.audio.v1',
  settings: 'bb.settings.v1',
};
