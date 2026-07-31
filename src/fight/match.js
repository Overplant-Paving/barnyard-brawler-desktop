// Match orchestration: round flow, hit resolution, hitstop, timer, projectiles,
// combo tracking, KO handling and best-of-three bookkeeping.

import * as C from '../config.js';
import { Fighter, S } from './fighter.js';
import { ProjectilePool } from './projectile.js';
import { overlaps, contactPoint, toWorld, hurtToWorld } from './hitbox.js';

export const PHASE = {
  intro: 'intro', fight: 'fight', ko: 'ko', roundEnd: 'roundEnd', matchEnd: 'matchEnd',
};

const boxA = { x: 0, y: 0, w: 0, h: 0 };
const boxB = { x: 0, y: 0, w: 0, h: 0 };
const boxC = { x: 0, y: 0, w: 0, h: 0 };
const boxD = { x: 0, y: 0, w: 0, h: 0 };
const pt = { x: 0, y: 0 };

export class Match {
  /**
   * @param {{p1:string,p2:string,arena:Object,mode:'ai'|'local',difficulty:string}} cfg
   * @param {{fx:Object, audio:Object, assets:Object}} services
   */
  constructor(cfg, controllers, services) {
    this.cfg = cfg;
    this.services = services;
    this.arena = cfg.arena;
    this.fighters = [
      new Fighter(cfg.p1, 0, controllers[0]),
      new Fighter(cfg.p2, 1, controllers[1]),
    ];
    this.projectiles = new ProjectilePool();
    this.frame = 0;
    this.hitstop = 0;
    this.phase = PHASE.intro;
    this.phaseFrame = 0;
    this.round = 0;
    this.wins = [0, 0];
    this.roundResults = [];
    this.count = C.ROUND_COUNT_START;
    this.countAcc = 0;
    this.combo = [
      { hits: 0, damage: 0, timer: 0, banner: '', bannerTimer: 0 },
      { hits: 0, damage: 0, timer: 0, banner: '', bannerTimer: 0 },
    ];
    this.superFreeze = 0;
    this.superOwner = -1;
    this.winner = -1;
    this.matchOver = false;
    this.slowmo = 0;
    this.announce = '';
    this.announceTimer = 0;
    this.matchFrames = 0;
    this.startRound(0);
  }

  get ai() { return this.cfg.mode === 'ai'; }

  // ─────────────────────────────────────────────────────────────── round flow
  startRound(index) {
    this.round = index;
    this.phase = PHASE.intro;
    this.phaseFrame = 0;
    this.count = C.ROUND_COUNT_START;
    this.countAcc = 0;
    this.hitstop = 0;
    this.superFreeze = 0;
    this.slowmo = 0;
    this.projectiles.clear();
    const mid = (this.arena.bounds.left + this.arena.bounds.right) / 2;
    this.fighters[0].resetRound(mid - 210);
    this.fighters[1].resetRound(mid + 210);
    for (const c of this.combo) { c.hits = 0; c.damage = 0; c.timer = 0; c.bannerTimer = 0; }
    this.setAnnounce(index === 0 ? 'ROUND ONE' : index === 1 ? 'ROUND TWO' : 'FINAL ROUND', 60);
    this.services.audio?.roundStart();
  }

  setAnnounce(text, frames) { this.announce = text; this.announceTimer = frames; }

  // ────────────────────────────────────────────────────────────────── stepping
  step() {
    this.frame++;
    if (this.announceTimer > 0) this.announceTimer--;
    for (const c of this.combo) {
      if (c.timer > 0 && --c.timer === 0) { c.hits = 0; c.damage = 0; }
      if (c.bannerTimer > 0) c.bannerTimer--;
    }

    if (this.superFreeze > 0) { this.superFreeze--; return; }
    if (this.hitstop > 0) { this.hitstop--; return; }

    this.phaseFrame++;
    switch (this.phase) {
      case PHASE.intro: this.stepIntro(); break;
      case PHASE.fight: this.stepFight(); break;
      case PHASE.ko: this.stepKO(); break;
      case PHASE.roundEnd: case PHASE.matchEnd: break;
      default: break;
    }
  }

  stepIntro() {
    if (this.phaseFrame >= C.ROUND_INTRO_FRAMES) {
      this.phase = PHASE.fight;
      this.phaseFrame = 0;
      for (const f of this.fighters) { f.setState(S.idle); f.controller.flush(); }
      this.setAnnounce('BRAWL!', 45);
      this.services.audio?.fightStart();
    }
  }

  stepFight() {
    this.matchFrames++;
    // Timer
    this.countAcc += C.STEP_MS;
    while (this.countAcc >= C.COUNT_MS) {
      this.countAcc -= C.COUNT_MS;
      if (this.count > 0) {
        this.count--;
        if (this.count === 10) this.services.audio?.hurry();
        if (this.count === 0) { this.onTimeout(); return; }
      }
    }

    const [a, b] = this.fighters;
    if (this.ai) this.services.ai?.think(this, b, a);

    a.update(b, this);
    b.update(a, this);

    this.resolveAttacks(a, b);
    this.resolveAttacks(b, a);
    this.projectiles.update((p, target, why) => this.onProjectileEnd(p, target, why));
    this.resolveProjectiles();
    this.pushOut(a, b);
    this.leash(a, b);

    if (!a.alive || !b.alive) this.onKO();
  }

  stepKO() {
    const [a, b] = this.fighters;
    a.update(b, this);
    b.update(a, this);
    this.pushOut(a, b);
    if (this.slowmo > 0) this.slowmo--;
    if (this.phaseFrame >= C.ROUND_OUTRO_FRAMES) this.endRound();
  }

  // ──────────────────────────────────────────────────────────── hit resolution
  resolveAttacks(att, def) {
    const hb = att.activeHitbox(boxA);
    if (!hb) return;
    const hurt = def.hurtboxWorld(boxB);
    if (!overlaps(hb, hurt)) return;

    const move = att.state === S.superMove
      ? att.move.hits[att.superHitIx]
      : att.move;
    const shape = att.state === S.superMove ? { ...att.move, ...move } : move;

    // Counter-stance (Ceecee) beats an incoming strike outright.
    if (def.countering && def.stateFrame >= def.move.startup &&
        def.stateFrame < def.move.startup + def.move.active) {
      def.countering = false;
      att.receiveHit(def, {
        type: 'special', damage: def.move.counterDamage,
        pushback: def.move.counterPushback, knockdown: true,
      }, undefined, this);
      this.hitstop = C.HITSTOP.special;
      this.services.fx?.impact(contactPoint(hb, hurt, pt).x, pt.y, 1.2);
      this.services.audio?.counter();
      this.addShake(6);
      def.toNeutral();
      return;
    }

    // Absorb stance (Hollis) converts the hit to meter.
    if (def.absorbing && def.stateFrame >= def.move.startup &&
        def.stateFrame < def.move.startup + def.move.active) {
      def.addMeter(def.move.absorbMeter);
      def.flash(C.PALETTE.denim, 10);
      this.hitstop = C.HITSTOP.light;
      this.services.fx?.guard(contactPoint(hb, hurt, pt).x, pt.y);
      this.services.audio?.absorb();
      att.hitLanded = true;
      return;
    }

    const result = def.receiveHit(att, shape, undefined, this);
    if (result === 'ignored') return;

    if (att.state !== S.superMove) att.hitLanded = true;
    else att.superHitIx++;

    contactPoint(hb, hurt, pt);

    if (result === 'block') {
      this.hitstop = Math.max(2, (C.HITSTOP[shape.type] ?? 3) - 1);
      this.services.fx?.guard(pt.x, pt.y);
      this.services.audio?.block();
      this.addShake(2);
      this.breakCombo(att.side);
      return;
    }
    if (result === 'armor') {
      this.hitstop = C.HITSTOP.light;
      this.services.fx?.guard(pt.x, pt.y);
      this.services.audio?.armor();
      this.addShake(3);
      return;
    }

    // Clean hit
    const stop = shape.hitstop ?? C.HITSTOP[shape.type] ?? C.HITSTOP.light;
    this.hitstop = stop;
    att.comboHits++;
    this.bumpCombo(att.side, shape.damage);
    this.services.fx?.impact(pt.x, pt.y, shape.type === 'super' ? 1.5 : 1);
    this.services.audio?.hit(shape.type, this.combo[att.side].hits, result === 'counter');
    this.addShake(shape.type === 'heavy' ? 5 : shape.type === 'super' ? 7 : 3);
    if (result === 'counter') this.services.fx?.counterFlash(pt.x, pt.y);
  }

  resolveProjectiles() {
    this.projectiles.forEach((p) => {
      const target = this.fighters[1 - p.owner.side];
      if (target.projInvuln) return;
      boxC.x = p.x - p.def.w / 2; boxC.y = p.y - p.def.h / 2;
      boxC.w = p.def.w; boxC.h = p.def.h;
      const hurt = target.hurtboxWorld(boxD);
      if (!overlaps(boxC, hurt)) return;

      // Orbin's Sputter Guard destroys one projectile and pays meter.
      if (target.deflecting && target.stateFrame >= target.move.startup &&
          target.stateFrame < target.move.startup + target.move.active) {
        target.addMeter(target.move.deflectMeter);
        target.flash(C.PALETTE.green, 8);
        p.active = false;
        this.services.fx?.guard(p.x, p.y);
        this.services.audio?.deflect();
        return;
      }

      const res = target.receiveHit(p.owner, {
        type: 'special', damage: p.def.damage, pushback: 60, hitstop: C.HITSTOP.special,
      }, undefined, this);
      if (res === 'ignored') return;
      p.active = false;
      if (res === 'block') {
        this.services.fx?.guard(p.x, p.y);
        this.services.audio?.block();
        this.breakCombo(p.owner.side);
      } else if (res === 'armor') {
        this.services.fx?.guard(p.x, p.y);
        this.services.audio?.armor();
      } else {
        this.hitstop = C.HITSTOP.special;
        p.owner.comboHits++;
        this.bumpCombo(p.owner.side, p.def.damage);
        this.services.fx?.impact(p.x, p.y, 1);
        this.services.audio?.hit('special', this.combo[p.owner.side].hits, false);
        this.addShake(3);
      }
    });
  }

  onProjectileEnd(p, target, why) {
    if (why === 'ground') this.services.fx?.dust(p.x, C.GROUND_Y);
  }

  resolveThrow(att, def) {
    const dist = Math.abs(att.x - def.x);
    const facingRight = (def.x - att.x) * att.facing > 0;
    if (dist > C.THROW.range || !facingRight) return;
    if (def.invulnerable || def.state === S.knockdown || def.state === S.thrown) return;

    // Throw tech — the defender pressed Throw inside the window.
    if (def.actionable && def.controller.peek('throw')) {
      def.controller.consume('throw');
      att.vx = -220 * att.facing;
      def.vx = 220 * att.facing;
      att.toNeutral(); def.toNeutral();
      this.hitstop = 8;
      this.services.fx?.guard((att.x + def.x) / 2, C.GROUND_Y - 180);
      this.services.audio?.throwTech();
      this.setAnnounce('TECH!', 40);
      return;
    }

    att.hitLanded = true;
    const ix = Math.min(att.comboHits, C.SCALING.length - 1);
    const dmg = Math.max(1, Math.round(C.THROW.damage * C.SCALING[ix]));
    def.health = Math.max(0, def.health - dmg);
    def.addMeter(dmg * C.METER_PER_DAMAGE_TAKEN);
    att.addMeter(dmg * C.METER_PER_DAMAGE_DEALT);
    def.applyThrown(att);
    this.hitstop = C.HITSTOP.throw;
    this.bumpCombo(att.side, dmg);
    this.services.fx?.impact(def.x, C.GROUND_Y - 160, 1.3);
    this.services.fx?.dust(def.x, C.GROUND_Y);
    this.services.audio?.throwHit();
    this.addShake(6);
  }

  // ───────────────────────────────────────────────────────────────── physics
  pushOut(a, b) {
    const minGap = (a.def.hurtbox.w + b.def.hurtbox.w) * 0.42;
    const d = b.x - a.x;
    const dist = Math.abs(d);
    if (dist >= minGap || dist === 0) return;
    const push = (minGap - dist) * C.PUSHOUT_RATE;
    const dir = Math.sign(d) || 1;
    const lb = this.arena.bounds.left, rb = this.arena.bounds.right;
    // A cornered fighter pushes the other one out instead of clipping the wall.
    const aAtWall = a.x <= lb + 1 || a.x >= rb - 1;
    const bAtWall = b.x <= lb + 1 || b.x >= rb - 1;
    if (aAtWall && !bAtWall) b.x += push * 2 * dir;
    else if (bAtWall && !aAtWall) a.x -= push * 2 * dir;
    else { a.x -= push * dir; b.x += push * dir; }
    a.x = Math.min(rb, Math.max(lb, a.x));
    b.x = Math.min(rb, Math.max(lb, b.x));
  }

  leash(a, b) {
    const d = b.x - a.x;
    if (Math.abs(d) <= C.MAX_SEPARATION) return;
    const over = (Math.abs(d) - C.MAX_SEPARATION) / 2;
    const dir = Math.sign(d);
    a.x += over * dir;
    b.x -= over * dir;
  }

  // ─────────────────────────────────────────────────────────────────── combo
  bumpCombo(side, damage) {
    const c = this.combo[side];
    c.hits++;
    c.damage += damage;
    c.timer = 60;
    for (const b of C.COMBO_BANNERS) {
      if (c.hits === b.hits) { c.banner = b.text; c.bannerTimer = 70; break; }
    }
  }

  breakCombo(side) {
    const c = this.combo[side];
    c.hits = 0; c.damage = 0; c.timer = 0;
    this.fighters[side].comboHits = 0;
  }

  // ─────────────────────────────────────────────────────────────────── events
  onMoveStart(f, move) {
    this.services.audio?.swing(move.type);
    if (move.commandGrab) this.services.fx?.grabFlash(f.x + 60 * f.facing, C.GROUND_Y - 200);
  }

  onSuperStart(f) {
    this.superFreeze = 42;
    this.superOwner = f.side;
    this.services.fx?.superBurst(f.x, C.GROUND_Y - f.def.renderHeight * 0.5);
    this.services.audio?.superStart();
    this.addShake(7);
    this.setAnnounce(f.def.moves.superMove.name.toUpperCase(), 100);
  }

  onThrowStart(f) { this.services.audio?.swing('light'); }
  onDash(f) { this.services.fx?.dust(f.x, C.GROUND_Y); this.services.audio?.dash(); }
  onWakeup(f) { this.services.fx?.dust(f.x, C.GROUND_Y); }

  spawnProjectile(f) {
    const sheet = this.services.assets?.projectile(f.id);
    const p = this.projectiles.spawn(f, f.def.projectile, sheet);
    if (p) this.services.audio?.projectile(f.id);
  }

  addShake(v) { this.services.fx?.shake(v); }

  // ──────────────────────────────────────────────────────────────── outcomes
  onKO() {
    const [a, b] = this.fighters;
    this.phase = PHASE.ko;
    this.phaseFrame = 0;
    this.slowmo = C.KO_SLOWMO_FRAMES;
    this.projectiles.clear();
    const aDown = !a.alive, bDown = !b.alive;
    if (aDown) { a.setState(S.knockdown); a.stunFrames = 999; }
    if (bDown) { b.setState(S.knockdown); b.stunFrames = 999; }
    if (aDown && bDown) this.roundWinner = -1;
    else this.roundWinner = aDown ? 1 : 0;
    if (this.roundWinner >= 0) this.fighters[this.roundWinner].setState(S.win);
    this.setAnnounce(this.roundWinner < 0 ? 'DOUBLE K.O.' : 'K.O.', 110);
    this.services.audio?.ko();
    this.addShake(8);
  }

  onTimeout() {
    const [a, b] = this.fighters;
    const pa = a.health / a.def.hp, pb = b.health / b.def.hp;
    this.phase = PHASE.ko;
    this.phaseFrame = 0;
    this.projectiles.clear();
    if (Math.abs(pa - pb) < 0.001) this.roundWinner = -1;
    else this.roundWinner = pa > pb ? 0 : 1;
    if (this.roundWinner >= 0) {
      this.fighters[this.roundWinner].setState(S.win);
      this.fighters[1 - this.roundWinner].setState(S.knockdown);
      this.fighters[1 - this.roundWinner].stunFrames = 999;
    }
    this.setAnnounce(this.roundWinner < 0 ? 'DRAW' : 'TIME UP', 110);
    this.services.audio?.timeUp();
  }

  endRound() {
    if (this.roundWinner >= 0) this.wins[this.roundWinner]++;
    this.roundResults.push(this.roundWinner);
    const done = this.wins[0] >= C.ROUNDS_TO_WIN || this.wins[1] >= C.ROUNDS_TO_WIN ||
      this.roundResults.length >= C.MAX_ROUNDS;
    if (done) {
      this.matchOver = true;
      this.phase = PHASE.matchEnd;
      this.winner = this.wins[0] === this.wins[1] ? -1 : (this.wins[0] > this.wins[1] ? 0 : 1);
      this.services.audio?.matchEnd(this.winner);
    } else {
      this.phase = PHASE.roundEnd;
    }
    this.phaseFrame = 0;
  }

  nextRound() {
    if (this.matchOver) return;
    this.startRound(this.roundResults.length);
  }

  /** Full rematch with the same fighters and arena. */
  rematch() {
    this.wins = [0, 0];
    this.roundResults = [];
    this.matchOver = false;
    this.winner = -1;
    this.matchFrames = 0;
    for (const f of this.fighters) f.meter = 0;
    this.startRound(0);
  }

  get elapsedSeconds() { return Math.floor(this.matchFrames / 60); }
}
