// Fair AI. It reads ONLY what a human can see — positions, states, animation
// progress — and only through a delayed snapshot ring sized by its difficulty's
// reaction time. It never reads the human's input buffer, and it acts by writing
// the same InputState a keyboard or gamepad produces (gdd.md §4).

import * as C from '../config.js';
import { S } from './fighter.js';

const SNAP = 40;

export class FighterAI {
  constructor(difficultyKey) {
    this.setDifficulty(difficultyKey);
    this.snapshots = [];
    for (let i = 0; i < SNAP; i++) {
      this.snapshots.push({ myX: 0, oppX: 0, oppState: '', oppFrame: 0, oppStartup: 0,
        oppHealth: 0, myHealth: 0, oppMeter: 0, valid: false });
    }
    this.head = 0;
    this.holdFrames = 0;      // frames left holding the current button intent
    this.cooldown = 0;        // frames before the next decision
    this.intent = null;
    this.rng = 0x2f6e2b1;
  }

  setDifficulty(key) {
    // Falling back silently on a typo'd key means the game quietly plays at the
    // wrong difficulty and nothing ever says so — say so.
    if (!C.AI[key]) console.warn(`[ai] unknown difficulty "${key}" — falling back to fair`);
    this.cfg = C.AI[key] ?? C.AI.fair;
    this.key = this.cfg.key;
  }

  rand() {                    // xorshift — deterministic, no allocation
    let x = this.rng;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.rng = x >>> 0;
    return (this.rng % 100000) / 100000;
  }

  reactionFrames(match) {
    const bonus = C.AI_ROUND_REACTION_BONUS[Math.min(match.round, C.AI_ROUND_REACTION_BONUS.length - 1)];
    return Math.max(4, this.cfg.reactionFrames + bonus);
  }

  aggression(match) {
    return this.cfg.aggression *
      C.AI_ROUND_AGGRESSION[Math.min(match.round, C.AI_ROUND_AGGRESSION.length - 1)];
  }

  /** @param {Match} match @param {Fighter} me @param {Fighter} opp */
  think(match, me, opp) {
    // Record the current world into the ring, then act on a DELAYED read.
    this.head = (this.head + 1) % SNAP;
    const now = this.snapshots[this.head];
    now.myX = me.x; now.oppX = opp.x;
    now.oppState = opp.state; now.oppFrame = opp.stateFrame;
    now.oppStartup = opp.move ? opp.move.startup : 0;
    now.oppHealth = opp.health; now.myHealth = me.health; now.oppMeter = opp.meter;
    now.valid = true;

    const st = me.controller.aiState;
    st.light = st.heavy = st.special = st.throw = false;

    if (match.phase !== 'fight' || !me.alive || !opp.alive) { st.dirX = 0; return; }

    const delay = this.reactionFrames(match);
    const past = this.snapshots[(this.head - delay + SNAP * 2) % SNAP];
    const view = past.valid ? past : now;

    if (this.holdFrames > 0) {
      this.holdFrames--;
      if (this.intent) this.applyIntent(st, this.intent);
      return;
    }
    if (this.cooldown > 0) { this.cooldown--; }

    const dist = Math.abs(view.oppX - view.myX);
    const toOpp = Math.sign(opp.x - me.x) || 1;
    const away = -toOpp;
    this.forwardDir = toOpp;   // "forward" for a Forward+Special input
    const reach = me.def.reach;
    const agg = this.aggression(match);
    const lowHealth = me.health / me.def.hp < 0.3;

    // ── Defence: the opponent (as seen `delay` frames ago) is attacking.
    const oppAttacking = view.oppState === S.attack || view.oppState === S.special ||
      view.oppState === S.superMove || view.oppState === S.throwStart;
    if (oppAttacking && dist < reach + 120) {
      const blockRoll = this.rand() < this.cfg.blockRate;
      if (blockRoll) {
        st.dirX = away;
        // Throws beat blocking — mix in an escape at higher difficulties.
        if (view.oppState === S.throwStart && this.rand() < this.cfg.punishRate) {
          this.commit(st, 'throw', 3, 10);
        }
        return;
      }
    }

    // ── Punish: the opponent whiffed and is in recovery.
    const oppRecovering = (view.oppState === S.attack || view.oppState === S.special) &&
      view.oppFrame > view.oppStartup + 3;
    if (oppRecovering && dist < reach + 40 && this.rand() < this.cfg.punishRate) {
      this.commit(st, this.cfg.comboDepth >= 3 ? 'heavy' : 'light', 3, 8);
      st.dirX = 0;
      return;
    }

    // ── Knockdown pressure / okizeme
    if (view.oppState === S.knockdown || view.oppState === S.thrown) {
      st.dirX = dist > reach * 0.8 ? toOpp : 0;
      return;
    }

    // ── Super when the meter is full.
    if (me.meter >= C.METER_MAX && dist < reach + 70 && this.rand() < this.cfg.meterUse) {
      this.commit(st, 'super', 4, 26);
      return;
    }

    if (this.cooldown > 0) { st.dirX = this.spacing(me, dist, toOpp, away, agg); return; }

    // ── Offence by archetype-flavoured range bands.
    const projectile = me.def.moves.sp1.fires === 'projectile';
    if (dist <= reach * 0.62 && this.rand() < agg * 0.9) {
      // In throw range: mix strikes and throws.
      if (dist < C.THROW.range && this.rand() < this.cfg.throwRate) {
        this.commit(st, 'throw', 3, 16);
      } else if (this.rand() < 0.42) {
        this.commit(st, 'heavy', 3, 22);
      } else {
        this.commit(st, 'light', 3, 12);
      }
      return;
    }
    if (dist < reach * 1.15 && this.rand() < agg * 0.7) {
      this.commit(st, this.rand() < 0.3 ? 'sp2' : 'light', 4, 18);
      return;
    }
    if (dist > reach * 2.2 && projectile && this.rand() < 0.45 * agg) {
      this.commit(st, 'sp1', 4, 26);
      return;
    }
    if (lowHealth && this.rand() < 0.25) {   // retreat and rebuild
      st.dirX = away;
      this.cooldown = 14;
      return;
    }

    // Occasional deliberate whiff so lower difficulties feel human.
    if (this.rand() < this.cfg.whiffRate * 0.25) {
      this.commit(st, 'light', 3, 20);
      return;
    }

    st.dirX = this.spacing(me, dist, toOpp, away, agg);
  }

  spacing(me, dist, toOpp, away, agg) {
    const reach = me.def.reach;
    if (dist > reach * 1.25) return toOpp;                 // close the gap
    if (dist < reach * 0.45) return this.rand() < 0.5 ? away : 0;  // reset spacing
    return this.rand() < agg * 0.35 ? toOpp : 0;
  }

  commit(st, intent, hold, cool) {
    this.intent = intent;
    this.holdFrames = hold;
    this.cooldown = cool;
    this.applyIntent(st, intent);
  }

  applyIntent(st, intent) {
    switch (intent) {
      case 'light': st.light = true; st.dirX = 0; break;
      case 'heavy': st.heavy = true; st.dirX = 0; break;
      case 'throw': st.throw = true; st.dirX = 0; break;
      case 'sp1': st.special = true; st.dirX = 0; break;
      case 'sp2': st.special = true; st.dirX = this.forwardDir ?? 0; break;
      case 'super': st.special = true; st.heavy = true; st.dirX = 0; break;
      default: break;
    }
  }

  reset() {
    this.holdFrames = 0;
    this.cooldown = 0;
    this.intent = null;
    for (const s of this.snapshots) s.valid = false;
  }
}
