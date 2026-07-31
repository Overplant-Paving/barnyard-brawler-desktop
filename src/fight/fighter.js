// The fighter state machine. One state at a time, explicit transitions.
// Frame data comes from data/fighters.js; nothing here hardcodes tuning.

import * as C from '../config.js';
import { FIGHTERS } from '../data/fighters.js';
import { toWorld, hurtToWorld } from './hitbox.js';

export const S = {
  idle: 'idle', walk: 'walk', dash: 'dash', block: 'block', blockstun: 'blockstun',
  attack: 'attack', special: 'special', superMove: 'super', throwStart: 'throwStart',
  thrown: 'thrown', hurt: 'hurt', knockdown: 'knockdown', wakeup: 'wakeup',
  ko: 'ko', intro: 'intro', win: 'win',
};

const ACTIONABLE = new Set([S.idle, S.walk, S.block]);

export class Fighter {
  constructor(defId, side, controller) {
    this.def = FIGHTERS[defId];
    this.id = defId;
    this.side = side;                  // 0 = P1 (left), 1 = P2 (right)
    this.controller = controller;
    this.sheets = null;                // wired by the preloader
    this.scale = 1;                    // renderHeight / idle bodyHeight
    this.x = 0; this.prevX = 0; this.vx = 0;
    this.facing = side === 0 ? 1 : -1;
    this.health = this.def.hp;
    this.meter = 0;
    this.state = S.intro;
    this.stateFrame = 0;
    this.move = null;
    this.moveKey = null;
    this.hitLanded = false;
    this.superHitIx = 0;
    this.stunFrames = 0;
    this.armor = 0;
    this.invulnUntil = -1;
    this.projInvuln = false;
    this.absorbing = false;
    this.countering = false;
    this.deflecting = false;
    this.comboHits = 0;                // hits landed in the current string
    this.flashFrames = 0;
    this.flashColor = null;
    this.dashDir = 0;
    this.throwTechWindow = 0;
    this.grabbedBy = null;
    this.lastBlockFrame = -999;
    this.wonRound = false;
  }

  // ───────────────────────────────────────────────────────────────── lifecycle
  resetRound(x) {
    this.x = x; this.prevX = x; this.vx = 0;
    this.facing = this.side === 0 ? 1 : -1;
    this.health = this.def.hp;
    this.state = S.intro; this.stateFrame = 0;
    this.move = null; this.moveKey = null;
    this.hitLanded = false; this.superHitIx = 0;
    this.stunFrames = 0; this.armor = 0; this.invulnUntil = -1;
    this.projInvuln = false; this.absorbing = false;
    this.countering = false; this.deflecting = false;
    this.comboHits = 0; this.flashFrames = 0; this.flashColor = null;
    this.dashDir = 0; this.throwTechWindow = 0; this.grabbedBy = null;
    this.wonRound = false;
    this.controller.flush();
  }

  resetMatch(x) { this.resetRound(x); this.meter = 0; }

  get alive() { return this.health > 0; }
  get actionable() { return ACTIONABLE.has(this.state); }
  get invulnerable() { return this.stateFrame < this.invulnUntil || this.state === S.wakeup; }

  /** Blocking = holding away from the opponent while actionable. */
  isBlocking() { return this.state === S.block || this.state === S.blockstun; }

  hurtboxWorld(out) { return hurtToWorld(this.def.hurtbox, this.x, C.GROUND_Y, out); }

  activeHitbox(out) {
    if (!this.move) return null;
    if (this.state === S.superMove) {
      const h = this.move.hits[this.superHitIx];
      if (!h || this.stateFrame !== h.at) return null;
      return toWorld(h.hitbox, this.x, C.GROUND_Y, this.facing, out);
    }
    if (!this.move.hitbox) return null;
    const s = this.move.startup;
    if (this.stateFrame < s || this.stateFrame >= s + this.move.active) return null;
    if (this.hitLanded) return null;
    return toWorld(this.move.hitbox, this.x, C.GROUND_Y, this.facing, out);
  }

  // ─────────────────────────────────────────────────────────────────── update
  update(opp, m) {
    this.prevX = this.x;
    this.stateFrame++;
    if (this.flashFrames > 0) this.flashFrames--;
    if (this.throwTechWindow > 0) this.throwTechWindow--;

    // Face the opponent whenever not committed to a move.
    if (this.actionable || this.state === S.dash) {
      this.facing = opp.x >= this.x ? 1 : -1;
    }

    switch (this.state) {
      case S.intro: break;                                   // match.js releases control
      case S.idle: case S.walk: case S.block: this.updateNeutral(opp, m); break;
      case S.dash: this.updateDash(opp, m); break;
      case S.blockstun: if (this.stateFrame >= this.stunFrames) this.toNeutral(); break;
      case S.attack: case S.special: this.updateMove(opp, m); break;
      case S.superMove: this.updateSuper(opp, m); break;
      case S.throwStart: this.updateThrow(opp, m); break;
      case S.hurt: this.updateHurt(m); break;
      case S.thrown: case S.knockdown: this.updateKnockdown(m); break;
      case S.wakeup: if (this.stateFrame >= C.WAKEUP_FRAMES) this.toNeutral(); break;
      case S.ko: case S.win: break;
      default: break;
    }

    this.integrate(m);
  }

  integrate(m) {
    this.x += this.vx / 60;
    this.vx *= 0.82;
    if (Math.abs(this.vx) < 2) this.vx = 0;
    const b = m.arena.bounds;
    if (this.x < b.left) { this.x = b.left; if (this.vx < 0) this.vx = 0; }
    if (this.x > b.right) { this.x = b.right; if (this.vx > 0) this.vx = 0; }
  }

  // ────────────────────────────────────────────────────────────────── neutral
  updateNeutral(opp, m) {
    const c = this.controller;
    const away = -this.facing;

    // Attacks first — a buffered press beats movement on the same frame.
    if (this.tryAttack(opp, m)) return;

    // Dash
    if (c.dashRequest !== 0) {
      this.dashDir = c.dashRequest;
      this.setState(S.dash);
      this.vx = C.DASH.speed * this.dashDir;
      m.onDash(this);
      c.dashRequest = 0;
      return;
    }

    const dir = c.held.dirX;
    if (dir === away && dir !== 0) {
      if (this.state !== S.block) this.setState(S.block);
      this.vx += (this.def.walkSpeed * 0.62 * dir - this.vx) * C.WALK_ACCEL;
    } else if (dir !== 0) {
      if (this.state !== S.walk) this.setState(S.walk);
      this.vx += (this.def.walkSpeed * dir - this.vx) * C.WALK_ACCEL;
    } else if (this.state !== S.idle) {
      this.setState(S.idle);
    }
  }

  /**
   * A dash is committed movement (gdd.md §4): no attacking, no blocking and no
   * stopping early for C.DASH.frames. Velocity is re-asserted every frame so the
   * dash holds its speed instead of bleeding out under `integrate`'s friction,
   * then eases over the last third so the stop reads as weight rather than a
   * wall. Buffered attack presses survive in the controller ring and fire on the
   * frame the dash ends, which is what makes dash-in pressure feel responsive.
   */
  updateDash(opp, m) {
    const t = this.stateFrame / C.DASH.frames;
    const ease = t < 0.66 ? 1 : Math.max(0, 1 - (t - 0.66) / 0.34);
    this.vx = C.DASH.speed * this.dashDir * ease;
    if (this.stateFrame >= C.DASH.frames) {
      this.vx *= C.DASH.friction;
      this.toNeutral();
    }
  }

  /** Consume buffered attack intent. Returns true if a move started. */
  tryAttack(opp, m) {
    const c = this.controller;
    const mv = this.def.moves;

    // Super: Special + Heavy held together with a full meter.
    if (this.meter >= C.METER_MAX && c.held.special && c.held.heavy) {
      c.consume('special'); c.consume('heavy');
      this.startSuper(m);
      return true;
    }
    if (c.consume('throw')) { this.startThrow(m); return true; }
    if (c.consume('special')) {
      const d = c.bufferedDir();
      let key = 'sp1';
      if (d === this.facing) key = 'sp2';
      else if (d === -this.facing) key = 'sp3';
      this.startMove(key, mv[key], S.special, m);
      return true;
    }
    if (c.consume('heavy')) { this.startMove('heavy', mv.heavy, S.attack, m); return true; }
    if (c.consume('light')) { this.startMove('light', mv.light, S.attack, m); return true; }
    return false;
  }

  toNeutral() {
    this.setState(S.idle);
    this.move = null; this.moveKey = null;
    this.hitLanded = false; this.armor = 0;
    this.projInvuln = false; this.absorbing = false;
    this.countering = false; this.deflecting = false;
  }

  setState(s) { this.state = s; this.stateFrame = 0; }

  // ─────────────────────────────────────────────────────────────────── moves
  startMove(key, move, state, m) {
    if (!move) return;
    this.moveKey = key;
    this.move = move;
    this.setState(state);
    this.hitLanded = false;
    this.comboHits = 0;
    this.armor = move.armorHits || 0;
    this.projInvuln = !!move.projectileInvuln;
    this.absorbing = !!move.absorb;
    this.countering = !!move.counter;
    this.deflecting = !!move.deflect;
    this.invulnUntil = move.invulnFrames ? move.invulnFrames[1] : -1;
    if (move.advance) this.vx = move.advance * this.facing;
    m.onMoveStart(this, move);
  }

  updateMove(opp, m) {
    const mv = this.move;
    if (!mv) { this.toNeutral(); return; }
    const total = mv.startup + (mv.active || 0) + mv.recovery;

    if (mv.fires === 'projectile' && this.stateFrame === mv.fireAt) {
      m.spawnProjectile(this);
    }
    if (this.stateFrame >= total) {
      // Meter reward for a committed special that whiffed.
      if (this.state === S.special && !this.hitLanded) {
        this.addMeter(mv.meterGain ?? C.METER_ON_WHIFFED_SPECIAL);
      }
      this.toNeutral();
    }
  }

  startSuper(m) {
    const mv = this.def.moves.superMove;
    this.moveKey = 'superMove';
    this.move = mv;
    this.setState(S.superMove);
    this.superHitIx = 0;
    this.comboHits = 0;
    this.meter = 0;
    this.invulnUntil = mv.startup;      // super start-up is invulnerable
    if (mv.advance) this.vx = mv.advance * this.facing;
    m.onSuperStart(this);
  }

  updateSuper(opp, m) {
    const mv = this.move;
    const last = mv.hits[mv.hits.length - 1];
    if (this.stateFrame > last.at + mv.recovery) this.toNeutral();
  }

  startThrow(m) {
    this.moveKey = 'throw';
    this.move = { ...C.THROW, id: 'throw', name: 'Throw', type: 'throw', curve: 'frontload' };
    this.setState(S.throwStart);
    this.hitLanded = false;
    m.onThrowStart(this);
  }

  updateThrow(opp, m) {
    const t = C.THROW;
    if (this.stateFrame === t.startup && !this.hitLanded) {
      m.resolveThrow(this, opp);
    }
    if (this.stateFrame >= t.startup + t.active + t.recovery) this.toNeutral();
  }

  // ────────────────────────────────────────────────────────────── being hit
  updateHurt(m) {
    if (this.stateFrame >= this.stunFrames) this.toNeutral();
  }

  updateKnockdown(m) {
    const fall = 18;
    if (this.stateFrame >= fall + C.KNOCKDOWN_GROUND_FRAMES) {
      this.setState(S.wakeup);
      m.onWakeup(this);
    }
  }

  /** @returns {'hit'|'block'|'armor'|'ignored'} */
  receiveHit(attacker, move, damageOverride, m) {
    if (this.invulnerable) return 'ignored';

    const type = move.type === 'super' ? 'super' : move.type;
    const raw = damageOverride ?? move.damage;

    // Blocking (throws and command grabs are unblockable)
    const canBlock = !move.unblockable && !move.commandGrab &&
      (this.state === S.block || this.state === S.blockstun ||
        (this.actionable && this.controller.held.dirX === -this.facing));
    if (canBlock) {
      const chip = Math.round(raw * (C.CHIP_RATIO[type] ?? 0));
      if (chip > 0) this.health = Math.max(0, this.health - chip);
      this.stunFrames = C.BLOCKSTUN[type] ?? C.BLOCKSTUN.light;
      this.setState(S.blockstun);
      this.vx = (move.pushback || 40) * 1.4 * -this.facing;
      this.addMeter(C.METER_ON_BLOCK);
      attacker.addMeter(C.METER_ON_BLOCK * 0.5);
      this.lastBlockFrame = m.frame;
      return 'block';
    }

    if (this.armor > 0 && !move.commandGrab) {
      this.armor--;
      this.health = Math.max(0, this.health - Math.round(raw * C.ARMOR_CHIP_RATIO));
      this.flash('#5B7B9A', 8);
      return 'armor';
    }

    // Counter-hit: struck during our own attack's start-up.
    const counter = (this.state === S.attack || this.state === S.special) &&
      this.move && this.stateFrame < this.move.startup;
    let dmg = raw * (counter ? C.COUNTER_HIT_MULT : 1);

    // Combo scaling is driven by the ATTACKER's running string.
    const ix = Math.min(attacker.comboHits, C.SCALING.length - 1);
    dmg = Math.max(1, Math.round(dmg * C.SCALING[ix]));

    this.health = Math.max(0, this.health - dmg);
    this.addMeter(dmg * C.METER_PER_DAMAGE_TAKEN);
    attacker.addMeter(dmg * C.METER_PER_DAMAGE_DEALT);

    const knock = move.knockdown || (counter && move.knockdownOnCounter) || move.commandGrab;
    this.stunFrames = (C.HITSTUN[type] ?? C.HITSTUN.light) + (counter ? C.COUNTER_HIT_EXTRA_STUN : 0);
    if (knock) {
      this.setState(S.knockdown);
      this.vx = (move.launch || C.KNOCKDOWN_FALL_PUSH) * -this.facing;
    } else {
      this.setState(S.hurt);
      this.vx = (move.pushback || 40) * -this.facing;
    }
    this.flash(counter ? C.PALETTE.gold : C.PALETTE.linen, counter ? 10 : 6);
    return counter ? 'counter' : 'hit';
  }

  applyThrown(attacker) {
    this.setState(S.thrown);
    this.stunFrames = 30;
    this.vx = C.THROW.launch * -attacker.facing;
    this.flash(C.PALETTE.red, 8);
  }

  addMeter(v) { this.meter = Math.min(C.METER_MAX, this.meter + v); }
  flash(color, frames) { this.flashColor = color; this.flashFrames = frames; }

  // ──────────────────────────────────────────────────────── animation lookup
  /** Which sheet the current state draws from. */
  sheetKey() {
    switch (this.state) {
      case S.walk: case S.dash: return 'walk';
      case S.attack: case S.throwStart: return 'strike';
      case S.special: case S.superMove: return 'special';
      case S.block: case S.blockstun: return 'guard';
      case S.hurt: case S.knockdown: case S.thrown: case S.wakeup: case S.ko: return 'hurt';
      case S.win: return 'idle';
      default: return 'idle';
    }
  }

  /** Frame index within that sheet, derived from state progress + frame data. */
  frameIndex(sheet) {
    const n = sheet.count;
    const f = this.stateFrame;
    switch (this.state) {
      case S.idle: case S.intro: case S.win: {
        // ping-pong so a 4-frame idle reads as an 8-frame breath
        const period = n * 2 - 2 || 1;
        const t = Math.floor(f / 8) % period;
        return t < n ? t : period - t;
      }
      case S.walk: {
        const speedScale = Math.min(2, 1 + Math.abs(this.vx) / (this.def.walkSpeed * 2));
        return Math.floor((f * speedScale) / 5.5) % n;
      }
      case S.dash: return Math.floor(f / 3) % n;
      case S.block: return 0;
      case S.blockstun: return 1 + Math.min(n - 2, Math.floor((f / Math.max(1, this.stunFrames)) * (n - 1)));
      case S.hurt: {
        const upTo = Math.max(1, Math.ceil(n / 2));
        return Math.min(upTo - 1, Math.floor((f / Math.max(1, this.stunFrames)) * upTo));
      }
      case S.knockdown: case S.thrown: {
        const fall = 18;
        if (f < fall) return Math.min(n - 1, Math.floor((f / fall) * n));
        return n - 1;
      }
      case S.wakeup: {
        const p = f / C.WAKEUP_FRAMES;
        return Math.max(0, Math.round((n - 1) * (1 - p)));
      }
      case S.ko: return n - 1;
      case S.attack: case S.special: case S.throwStart: return this.moveFrame(n);
      case S.superMove: {
        const mv = this.move;
        const last = mv.hits[mv.hits.length - 1];
        const total = last.at + mv.recovery;
        const p = Math.min(1, this.stateFrame / total);
        // hold the extension frame across the multi-hit body
        const peak = Math.max(1, Math.round(n * 0.5));
        if (p < 0.25) return Math.floor((p / 0.25) * peak);
        if (p < 0.8) return peak;
        return Math.min(n - 1, peak + Math.floor(((p - 0.8) / 0.2) * (n - 1 - peak)));
      }
      default: return 0;
    }
  }

  /**
   * Map a move's startup/active/recovery windows onto sheet frames. The `curve`
   * biases the start-up portion, which is exactly what makes Light and Heavy read
   * as different attacks while sharing one `strike` sheet (gdd.md §12.4).
   */
  moveFrame(n) {
    const mv = this.move;
    if (!mv) return 0;
    const peak = Math.max(1, Math.round(n * 0.5));    // the full-extension frame
    const f = this.stateFrame;
    const su = Math.max(1, mv.startup);
    if (mv.curve === 'hold') return Math.min(n - 1, 1);
    if (f < su) {
      const p = f / su;
      const biased = mv.curve === 'windup' ? Math.pow(p, 1.75) : Math.pow(p, 0.55);
      return Math.min(peak - 1, Math.floor(biased * peak));
    }
    const act = mv.active || 1;
    if (f < su + act) return peak;
    const rec = Math.max(1, mv.recovery);
    const p = Math.min(1, (f - su - act) / rec);
    return Math.min(n - 1, peak + Math.round(p * (n - 1 - peak)));
  }
}
