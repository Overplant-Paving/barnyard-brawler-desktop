// The roster. Pure design data straight out of design/gdd.md §3.
//
// Geometry convention (fighter-local, mirrored by facing):
//   x  = forward offset in px from the fighter's origin (feet centre)
//   y  = offset from the ground line, NEGATIVE is up
//   w/h= box size in px; a box spans y .. y+h  (so y:-190,h:70 is chest height)
//
// Frame data is in integer 60 Hz simulation frames.

const KD = true;

/** Multi-hit super helper: n hits every `every` frames starting at `from`. */
function ticks(from, every, n, damage, box, hitstop = 4) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ at: from + i * every, damage, hitbox: box, hitstop });
  }
  return out;
}

export const FIGHTERS = {
  // ─────────────────────────────────────────────────────────── Jubal Strum
  jubal: {
    id: 'jubal', name: 'Jubal Strum', epithet: 'The Six-String Sledge',
    archetype: 'Reach Zoner',
    blurb: 'Longest reach in the county. Says maybe nine words a match.',
    personality: 'A laconic luthier who plays one lazy lick before every round and one after every win.',
    hp: 1010, walkSpeed: 150, renderHeight: 310, reach: 132, weight: 'light',
    hurtbox: { w: 96, h: 300 },
    stats: { power: 3, speed: 3, range: 5, defense: 2 },
    strengths: ['Unmatched poke range', 'Strongest neutral game', 'Safest whiffs at max range'],
    weaknesses: ['Third-lowest health', 'Long recovery when he misses', 'Genuinely bad up close'],
    projectile: {
      key: 'chord-ring', sheet: 'fx.projectiles.chordRing',
      speed: 340, damage: 62, w: 86, h: 86, y: -196, life: 150, arc: 0,
    },
    moves: {
      light: { id: 'light', name: 'Neck Poke', sheet: 'strike', type: 'light',
        startup: 6, active: 3, recovery: 9, damage: 54, pushback: 30,
        hitbox: { x: 62, y: -200, w: 132, h: 62 }, curve: 'frontload',
        cancels: ['heavy', 'sp1', 'sp2', 'sp3', 'throw'] },
      heavy: { id: 'heavy', name: 'Sledge Swing', sheet: 'strike', type: 'heavy',
        startup: 13, active: 4, recovery: 17, damage: 102, pushback: 76,
        hitbox: { x: 70, y: -230, w: 148, h: 104 }, curve: 'windup',
        cancels: ['sp1', 'sp2', 'sp3'], knockdownOnCounter: KD },
      sp1: { id: 'sp1', name: "Hollerin' Chord", sheet: 'special', type: 'special',
        startup: 10, active: 2, recovery: 22, damage: 0, pushback: 0,
        curve: 'windup', fires: 'projectile', fireAt: 11, meterGain: 6 },
      sp2: { id: 'sp2', name: 'String Slinger', sheet: 'special', type: 'special',
        startup: 16, active: 5, recovery: 20, damage: 104, pushback: 90,
        hitbox: { x: 58, y: -250, w: 128, h: 150 }, curve: 'windup',
        advance: 150, knockdown: KD },
      sp3: { id: 'sp3', name: 'Fret Ladder', sheet: 'special', type: 'special',
        startup: 8, active: 6, recovery: 26, damage: 78, pushback: 60,
        hitbox: { x: 40, y: -330, w: 96, h: 200 }, curve: 'frontload',
        antiAir: true, knockdown: KD, invulnFrames: [8, 12] },
      superMove: { id: 'super', name: 'Encore of the Ozarks', sheet: 'special',
        type: 'super', startup: 12, recovery: 34, curve: 'windup',
        hits: [
          ...ticks(13, 5, 6, 34, { x: 70, y: -240, w: 180, h: 120 }, 3),
          { at: 46, damage: 108, hitbox: { x: 76, y: -250, w: 200, h: 170 },
            hitstop: 10, knockdown: KD, pushback: 300 },
        ] },
    },
  },

  // ──────────────────────────────────────────────────── Sprocket Thibodeaux
  sprocket: {
    id: 'sprocket', name: 'Sprocket Thibodeaux', epithet: 'The Bayou Wrench',
    archetype: 'Turtle / Setup',
    blurb: 'Talks to the machinery more than to you. Calls everybody "sha".',
    personality: 'A diesel mechanic who fixes the arena between rounds without being asked.',
    hp: 1035, walkSpeed: 135, renderHeight: 265, reach: 88, weight: 'medium',
    hurtbox: { w: 118, h: 255 },
    stats: { power: 4, speed: 2, range: 2, defense: 5 },
    strengths: ['Best defensive toolkit', 'Fastest projectile in the game', 'High health for her size'],
    weaknesses: ['Shortest reach in the roster', 'Poor mobility', 'Must earn every inch of ground'],
    projectile: {
      key: 'rivet', sheet: 'fx.projectiles.rivet',
      speed: 620, damage: 44, w: 56, h: 40, y: -172, life: 120, arc: 0,
    },
    moves: {
      light: { id: 'light', name: 'Wrench Tap', sheet: 'strike', type: 'light',
        startup: 5, active: 3, recovery: 10, damage: 52, pushback: 28,
        hitbox: { x: 48, y: -180, w: 88, h: 64 }, curve: 'frontload',
        cancels: ['heavy', 'sp1', 'sp2', 'sp3', 'throw'] },
      heavy: { id: 'heavy', name: 'Torque Chunk', sheet: 'strike', type: 'heavy',
        startup: 12, active: 4, recovery: 19, damage: 98, pushback: 72,
        hitbox: { x: 52, y: -212, w: 104, h: 116 }, curve: 'windup',
        cancels: ['sp1', 'sp2', 'sp3'], knockdownOnCounter: KD },
      sp1: { id: 'sp1', name: 'Bolt Spitter', sheet: 'special', type: 'special',
        startup: 9, active: 2, recovery: 20, damage: 0, pushback: 0,
        curve: 'frontload', fires: 'projectile', fireAt: 10, meterGain: 5 },
      sp2: { id: 'sp2', name: 'Grease Slide', sheet: 'special', type: 'special',
        startup: 11, active: 8, recovery: 22, damage: 84, pushback: 80,
        hitbox: { x: 46, y: -84, w: 140, h: 84 }, curve: 'frontload',
        advance: 220, knockdown: KD, low: true },
      sp3: { id: 'sp3', name: 'Backfire', sheet: 'special', type: 'special',
        startup: 7, active: 4, recovery: 20, damage: 40, pushback: 180,
        hitbox: { x: 40, y: -190, w: 110, h: 110 }, curve: 'frontload',
        meterGain: 12 },
      superMove: { id: 'super', name: 'Full Tune-Up', sheet: 'special',
        type: 'super', startup: 10, recovery: 32, curve: 'frontload',
        hits: [
          ...ticks(11, 4, 8, 30, { x: 46, y: -200, w: 128, h: 150 }, 3),
          { at: 45, damage: 96, hitbox: { x: 54, y: -220, w: 150, h: 180 },
            hitstop: 10, knockdown: KD, pushback: 320 },
        ] },
    },
  },

  // ───────────────────────────────────────────────────────── Hollis Braddock
  hollis: {
    id: 'hollis', name: 'Hollis Braddock', epithet: 'The Hog Whisperer',
    archetype: 'Armored Rushdown',
    blurb: 'The gentlest man in the county. Apologizes after every knockdown.',
    personality: 'Helps you up between rounds and absolutely will not stop charging at you.',
    hp: 1055, walkSpeed: 145, renderHeight: 300, reach: 104, weight: 'heavy',
    hurtbox: { w: 132, h: 290 },
    stats: { power: 4, speed: 3, range: 3, defense: 3 },
    strengths: ['Armor on his approach', 'High health', 'Terrifying forward pressure'],
    weaknesses: ['Very wide hurtbox', 'Punished hard when his armor is baited', 'Long stopping distance'],
    projectile: {
      key: 'slop-lob', sheet: 'fx.projectiles.slopLob',
      speed: 400, damage: 66, w: 78, h: 68, y: -300, life: 130, arc: 720,
    },
    moves: {
      light: { id: 'light', name: 'Bucket Bump', sheet: 'strike', type: 'light',
        startup: 6, active: 3, recovery: 12, damage: 50, pushback: 34,
        hitbox: { x: 56, y: -196, w: 104, h: 70 }, curve: 'frontload',
        cancels: ['heavy', 'sp1', 'sp2', 'sp3', 'throw'] },
      heavy: { id: 'heavy', name: 'Feed-Time Haymaker', sheet: 'strike', type: 'heavy',
        startup: 14, active: 5, recovery: 22, damage: 94, pushback: 86,
        hitbox: { x: 62, y: -240, w: 120, h: 130 }, curve: 'windup',
        cancels: ['sp1', 'sp2'], knockdownOnCounter: KD },
      sp1: { id: 'sp1', name: 'Slop Toss', sheet: 'special', type: 'special',
        startup: 15, active: 2, recovery: 24, damage: 0, pushback: 0,
        curve: 'windup', fires: 'projectile', fireAt: 16, meterGain: 6 },
      sp2: { id: 'sp2', name: 'Hog Charge', sheet: 'special', type: 'special',
        startup: 16, active: 10, recovery: 36, damage: 80, pushback: 100,
        hitbox: { x: 54, y: -220, w: 130, h: 170 }, curve: 'frontload',
        advance: 300, knockdown: KD, armorHits: 1 },
      sp3: { id: 'sp3', name: 'Sty Stance', sheet: 'special', type: 'special',
        startup: 4, active: 14, recovery: 16, damage: 0, curve: 'hold',
        absorb: true, absorbMeter: 18 },
      superMove: { id: 'super', name: 'Stampede Sunday', sheet: 'special',
        type: 'super', startup: 12, recovery: 36, curve: 'frontload',
        advance: 520,
        hits: [
          ...ticks(13, 6, 5, 44, { x: 58, y: -230, w: 150, h: 180 }, 3),
          { at: 45, damage: 118, hitbox: { x: 66, y: -250, w: 176, h: 200 },
            hitstop: 10, knockdown: KD, pushback: 340 },
        ] },
    },
  },

  // ───────────────────────────────────────────────────────── Ceecee Ashwood
  ceecee: {
    id: 'ceecee', name: 'Ceecee Ashwood', epithet: 'Mamaw',
    archetype: 'Tiny Zoner',
    blurb: 'Offers you a jar of preserves, asks after your mother, then flattens you.',
    personality: 'Sweetly menacing. Wins the county blue ribbon every single year.',
    hp: 990, walkSpeed: 140, renderHeight: 225, reach: 96, weight: 'feather',
    hurtbox: { w: 86, h: 215 },
    stats: { power: 2, speed: 4, range: 4, defense: 4 },
    strengths: ['Smallest hurtbox in the game', 'Best anti-air', 'Fastest normals'],
    weaknesses: ['Lowest health in the roster', 'Lowest damage per hit', 'Weak forward mobility'],
    projectile: {
      key: 'cork', sheet: 'fx.projectiles.cork',
      speed: 520, damage: 40, w: 48, h: 48, y: -168, life: 120, arc: 0,
    },
    moves: {
      light: { id: 'light', name: 'Quick Jar', sheet: 'strike', type: 'light',
        startup: 4, active: 2, recovery: 7, damage: 62, pushback: 24,
        hitbox: { x: 48, y: -150, w: 112, h: 58 }, curve: 'frontload',
        cancels: ['heavy', 'sp1', 'sp2', 'sp3', 'throw'] },
      heavy: { id: 'heavy', name: 'Jug Hook', sheet: 'strike', type: 'heavy',
        startup: 9, active: 3, recovery: 17, damage: 118, pushback: 66,
        hitbox: { x: 48, y: -186, w: 108, h: 104 }, curve: 'windup',
        cancels: ['sp1', 'sp2', 'sp3'], knockdownOnCounter: KD },
      sp1: { id: 'sp1', name: 'Cork Popper', sheet: 'special', type: 'special',
        startup: 8, active: 2, recovery: 18, damage: 0, pushback: 0,
        curve: 'frontload', fires: 'projectile', fireAt: 9, meterGain: 5 },
      sp2: { id: 'sp2', name: 'Fizz Geyser', sheet: 'special', type: 'special',
        startup: 9, active: 8, recovery: 24, damage: 124, pushback: 70,
        hitbox: { x: 52, y: -340, w: 92, h: 260 }, curve: 'frontload',
        antiAir: true, knockdown: KD },
      sp3: { id: 'sp3', name: 'Porch Sit', sheet: 'special', type: 'special',
        startup: 3, active: 12, recovery: 18, damage: 0, curve: 'hold',
        counter: true, counterDamage: 96, counterPushback: 200 },
      superMove: { id: 'super', name: 'Sunday Best Batch', sheet: 'special',
        type: 'super', startup: 14, recovery: 34, curve: 'windup',
        hits: [
          { at: 15, damage: 92, hitbox: { x: 110, y: -340, w: 110, h: 260 }, hitstop: 4 },
          { at: 27, damage: 98, hitbox: { x: 250, y: -340, w: 110, h: 260 }, hitstop: 4 },
          { at: 39, damage: 160, hitbox: { x: 390, y: -360, w: 130, h: 290 },
            hitstop: 10, knockdown: KD, pushback: 300 },
        ] },
    },
  },

  // ────────────────────────────────────────────────────────── Delphie Kreech
  delphie: {
    id: 'delphie', name: 'Delphie Kreech', epithet: 'Landslide',
    archetype: 'Grappler',
    blurb: 'Treats a body slam as an especially warm handshake.',
    personality: 'Booming, delighted, enormous — thrilled every time somebody survives one.',
    hp: 1070, walkSpeed: 118, renderHeight: 345, reach: 112, weight: 'super',
    hurtbox: { w: 144, h: 335 },
    stats: { power: 5, speed: 1, range: 3, defense: 4 },
    strengths: ['Highest health and damage', 'The only command grab', 'Wins every trade'],
    weaknesses: ['Slowest walk speed', 'No real projectile answer', 'Largest hurtbox in the game'],
    projectile: {
      key: 'shockwave', sheet: 'fx.projectiles.shockwave',
      speed: 300, damage: 80, w: 110, h: 76, y: -76, life: 110, arc: 0, grounded: true,
    },
    moves: {
      light: { id: 'light', name: 'Ridge Slap', sheet: 'strike', type: 'light',
        startup: 7, active: 3, recovery: 13, damage: 54, pushback: 38,
        hitbox: { x: 60, y: -228, w: 112, h: 76 }, curve: 'frontload',
        cancels: ['heavy', 'sp1', 'sp2', 'sp3', 'throw'] },
      heavy: { id: 'heavy', name: 'Timber Drop', sheet: 'strike', type: 'heavy',
        startup: 16, active: 5, recovery: 24, damage: 112, pushback: 96,
        hitbox: { x: 66, y: -290, w: 128, h: 180 }, curve: 'windup',
        cancels: ['sp1', 'sp2'], knockdown: KD },
      sp1: { id: 'sp1', name: 'Ridge Rattler', sheet: 'special', type: 'special',
        startup: 14, active: 4, recovery: 26, damage: 0, pushback: 0,
        curve: 'windup', fires: 'projectile', fireAt: 16, meterGain: 6 },
      sp2: { id: 'sp2', name: 'Timber Toss', sheet: 'special', type: 'special',
        startup: 9, active: 3, recovery: 30, damage: 124, pushback: 0,
        hitbox: { x: 30, y: -300, w: 118, h: 300 }, curve: 'frontload',
        commandGrab: true, unblockable: true, knockdown: KD, launch: 300 },
      sp3: { id: 'sp3', name: 'Rockslide Roll', sheet: 'special', type: 'special',
        startup: 8, active: 12, recovery: 20, damage: 72, pushback: 70,
        hitbox: { x: 40, y: -110, w: 140, h: 110 }, curve: 'frontload',
        advance: 260, armorHits: 1 },
      superMove: { id: 'super', name: 'Whole Dang Mountain', sheet: 'special',
        type: 'super', startup: 10, recovery: 38, curve: 'frontload',
        hits: [
          { at: 11, damage: 120, hitbox: { x: 40, y: -320, w: 140, h: 320 }, hitstop: 6 },
          ...ticks(24, 6, 4, 46, { x: 46, y: -300, w: 150, h: 300 }, 3),
          { at: 52, damage: 148, hitbox: { x: 56, y: -320, w: 190, h: 320 },
            hitstop: 12, knockdown: KD, pushback: 380 },
        ] },
    },
  },

  // ─────────────────────────────────────────────────────────────── Orbin Fitch
  orbin: {
    id: 'orbin', name: 'Orbin Fitch', epithet: 'The Holler Tinkerer',
    archetype: 'Speed / Tricky',
    blurb: 'Every move is "a prototype, mind you" — and he is offended when one works.',
    personality: 'Talks at triple speed and narrates his own moves while making them.',
    hp: 1000, walkSpeed: 190, renderHeight: 285, reach: 100, weight: 'light',
    hurtbox: { w: 92, h: 275 },
    stats: { power: 2, speed: 5, range: 3, defense: 2 },
    strengths: ['Fastest walk and dash', 'Only projectile-immune approach', 'Best at escaping pressure'],
    weaknesses: ['Lowest damage output', 'Second-lowest health', 'Every tool is a hard commitment'],
    projectile: {
      key: 'bottle-rocket', sheet: 'fx.projectiles.bottleRocket',
      speed: 460, damage: 46, w: 68, h: 44, y: -190, life: 130, arc: 140,
    },
    moves: {
      light: { id: 'light', name: 'Gadget Jab', sheet: 'strike', type: 'light',
        startup: 4, active: 2, recovery: 9, damage: 48, pushback: 24,
        hitbox: { x: 50, y: -188, w: 100, h: 56 }, curve: 'frontload',
        cancels: ['heavy', 'sp1', 'sp2', 'sp3', 'throw'] },
      heavy: { id: 'heavy', name: 'Piston Punch', sheet: 'strike', type: 'heavy',
        startup: 10, active: 3, recovery: 18, damage: 96, pushback: 68,
        hitbox: { x: 56, y: -214, w: 112, h: 96 }, curve: 'windup',
        cancels: ['sp1', 'sp2', 'sp3'], knockdownOnCounter: KD },
      sp1: { id: 'sp1', name: 'Bottle Rocket', sheet: 'special', type: 'special',
        startup: 10, active: 2, recovery: 20, damage: 0, pushback: 0,
        curve: 'frontload', fires: 'projectile', fireAt: 11, meterGain: 5 },
      sp2: { id: 'sp2', name: 'Spring Loaded', sheet: 'special', type: 'special',
        startup: 8, active: 8, recovery: 24, damage: 100, pushback: 84,
        hitbox: { x: 50, y: -190, w: 130, h: 130 }, curve: 'frontload',
        advance: 340, knockdown: KD, projectileInvuln: true },
      sp3: { id: 'sp3', name: 'Sputter Guard', sheet: 'special', type: 'special',
        startup: 5, active: 20, recovery: 14, damage: 0, curve: 'hold',
        deflect: true, deflectMeter: 10 },
      superMove: { id: 'super', name: 'The Contraption', sheet: 'special',
        type: 'super', startup: 12, recovery: 32, curve: 'frontload',
        hits: [
          ...ticks(13, 4, 9, 30, { x: 52, y: -210, w: 140, h: 190 }, 2),
          { at: 49, damage: 86, hitbox: { x: 60, y: -230, w: 164, h: 210 },
            hitstop: 10, knockdown: KD, pushback: 300 },
        ] },
    },
  },
};

export const ROSTER = ['jubal', 'sprocket', 'hollis', 'ceecee', 'delphie', 'orbin'];

/** Move ids in the order the How-To-Play move list shows them. */
export const MOVE_ORDER = ['light', 'heavy', 'throw', 'sp1', 'sp2', 'sp3', 'superMove'];

export const MOVE_INPUT_LABEL = {
  light: 'Light', heavy: 'Heavy', throw: 'Throw',
  sp1: 'Special', sp2: 'Forward + Special', sp3: 'Back + Special',
  superMove: 'Special + Heavy (meter full)',
};

/** Total super damage, for the select screen's move list. */
export function superDamage(f) {
  return f.moves.superMove.hits.reduce((s, h) => s + h.damage, 0);
}
