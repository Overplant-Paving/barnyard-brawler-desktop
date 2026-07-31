// The preloader. Reads assets/manifest.json, loads ONLY jobs with
// status "accepted", decodes everything before the first gameplay frame, and
// fails loudly and visibly on any missing file (tech-plan.md §6).

import { loadSheet, loadImage, loadJSON } from './render/sprite.js';
import { loadArena, ARENA_IDS } from './data/arenas.js';
import { ROSTER, FIGHTERS } from './data/fighters.js';

const CORE_ACTIONS = ['idle', 'walk', 'strike'];
const COMBAT_ACTIONS = ['guard', 'hurt', 'special'];

/** Which prop-pack cell holds which fighter's bust (brief-pinned reading order). */
const PORTRAIT_CELL = { jubal: 0, sprocket: 1, hollis: 2, ceecee: 3, delphie: 4, orbin: 5 };
export const EMBLEM_CELL = { rosette: 6, corn: 7, bell: 8 };

const PROJECTILE_DIR = {
  jubal: 'assets/fx/projectiles-a/chord-ring',
  sprocket: 'assets/fx/projectiles-a/rivet',
  ceecee: 'assets/fx/projectiles-a/cork',
  hollis: 'assets/fx/projectiles-b/slop-lob',
  delphie: 'assets/fx/projectiles-b/shockwave',
  orbin: 'assets/fx/projectiles-b/bottle-rocket',
};

export class Assets {
  constructor() {
    this.manifest = null;
    this.accepted = new Set();
    this.fighters = {};      // id -> { idle, walk, strike, guard, hurt, special }
    this.arenas = {};        // id -> data
    this.plates = {};        // id -> { sky, far_bg, mid_bg, near_bg }
    this.previews = {};
    this.fx = {};            // impact, guard, dust, burst, charge
    this.projectiles = {};   // fighter id -> sheet
    this.portraitSheet = null;
    this.title = null;
    this.warnings = [];
  }

  has(jobId) { return this.accepted.has(jobId); }

  async load(onProgress) {
    this.manifest = await loadJSON('assets/manifest.json');
    for (const j of this.manifest.jobs) if (j.status === 'accepted') this.accepted.add(j.id);

    const tasks = [];
    const push = (label, fn) => tasks.push({ label, fn });

    // ── fighters
    for (const id of ROSTER) {
      if (this.has(`${id}-core`)) {
        for (const a of CORE_ACTIONS) {
          push(`${id} ${a}`, async () => {
            (this.fighters[id] ||= {})[a] = await loadSheet(`assets/fighters/${id}/${a}`);
          });
        }
      }
      if (this.has(`${id}-combat`)) {
        for (const a of COMBAT_ACTIONS) {
          push(`${id} ${a}`, async () => {
            (this.fighters[id] ||= {})[a] = await loadSheet(`assets/fighters/${id}/${a}`);
          });
        }
      }
    }

    // ── arenas
    for (const id of ARENA_IDS) {
      if (!this.has(`arena-${id}`)) continue;
      push(`arena ${id}`, async () => {
        this.arenas[id] = await loadArena(id);
        const plates = {};
        await Promise.all(this.arenas[id].parallax.map(async (p) => {
          plates[p.plate] = await loadImage(`assets/arenas/${id}/${p.plate}.png`);
        }));
        this.plates[id] = plates;
      });
    }

    // ── fx
    if (this.has('fx-combat-pack')) {
      for (const k of ['impact', 'guard', 'dust']) {
        push(`fx ${k}`, async () => { this.fx[k] = await loadSheet(`assets/fx/combat/${k}`); });
      }
    }
    if (this.has('fx-super-burst')) {
      for (const k of ['burst', 'charge']) {
        push(`fx ${k}`, async () => { this.fx[k] = await loadSheet(`assets/fx/super/${k}`); });
      }
    }
    for (const [fid, dir] of Object.entries(PROJECTILE_DIR)) {
      const job = dir.includes('projectiles-a') ? 'fx-projectiles-a' : 'fx-projectiles-b';
      if (!this.has(job)) continue;
      push(`projectile ${fid}`, async () => { this.projectiles[fid] = await loadSheet(dir); });
    }

    // ── ui
    if (this.has('roster-portraits')) {
      push('portraits', async () => { this.portraitSheet = await loadSheet('assets/ui/portraits'); });
    }
    if (this.has('title-scene')) {
      push('title art', async () => { this.title = await loadImage('assets/scenes/title-scene.png'); });
    }

    let done = 0;
    for (const t of tasks) {
      await t.fn();
      done++;
      if (onProgress) onProgress(done / tasks.length, t.label);
    }

    this.audit();
    return this;
  }

  /** Record anything the manifest says is accepted but the roster still lacks. */
  audit() {
    for (const id of ROSTER) {
      const f = this.fighters[id];
      const need = [...CORE_ACTIONS, ...COMBAT_ACTIONS];
      const missing = need.filter((a) => !f || !f[a]);
      if (missing.length) this.warnings.push(`${FIGHTERS[id].name}: missing ${missing.join(', ')}`);
    }
    if (!Object.keys(this.arenas).length) this.warnings.push('no arena assets accepted');
    for (const w of this.warnings) console.warn('[assets]', w);
  }

  /** Fighters whose six sheets are all present — the only ones offered on select. */
  playable() {
    return ROSTER.filter((id) => {
      const f = this.fighters[id];
      return f && [...CORE_ACTIONS, ...COMBAT_ACTIONS].every((a) => f[a]);
    });
  }

  fighter(id) { return this.fighters[id] || null; }
  arena(id) { return this.arenas[id]; }
  arenaPlates(id) { return this.plates[id] || null; }
  hasArena(id) { return !!this.arenas[id]; }
  projectile(id) { return this.projectiles[id] || null; }
  portraits() { return this.portraitSheet; }
  portraitIndex(id) { return this.portraitSheet ? (PORTRAIT_CELL[id] ?? -1) : -1; }
  titleScene() { return this.title; }

  /**
   * One scalar per fighter, measured once from its idle sheet, applied to every
   * action sheet — so no action can visually resize the character
   * (quality-bar §2 "Consistent scale").
   */
  scaleFor(id, renderHeight) {
    const f = this.fighters[id];
    if (!f || !f.idle) return 1;
    return renderHeight / f.idle.bodyHeight;
  }

  /** Hand the FX sheets to the runtime FX system. */
  wireFX(fx) { fx.sheets = this.fx; }
}
