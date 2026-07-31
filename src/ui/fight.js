// The fight screen: owns the Match, the camera, the HUD and the round/match
// result overlays. Pause is pushed on top and genuinely halts simulation.

import * as C from '../config.js';
import { Match, PHASE } from '../fight/match.js';
import { FighterAI } from '../fight/ai.js';
import { Camera } from '../render/camera.js';
import { HUD } from './hud.js';
import { FIGHTERS } from '../data/fighters.js';
import { outlined, plain, panel, focusRing, easeOut, clamp01 } from '../render/text.js';
import { Menu, readNav } from './router.js';
import * as input from '../core/input.js';
import { SYSTEM_KEYS } from '../core/bindings.js';

export class FightScreen {
  constructor(services, controllers) {
    this.s = services;
    this.controllers = controllers;
    this.camera = new Camera();
    this.hud = new HUD();
    this.ai = new FighterAI('fair');
    this.match = null;
    this.vsFrames = 0;
    this.resultMenu = new Menu([
      { id: 'rematch', label: 'Rematch' },
      { id: 'change', label: 'Change Fighter' },
      { id: 'title', label: 'Back to Title' },
    ], { onMove: () => this.s.audio.menuMove() });
  }

  srLabel() {
    if (!this.match) return 'Fight';
    if (this.match.phase === PHASE.matchEnd) {
      const w = this.match.winner;
      return w < 0 ? 'Match draw. Choose rematch, change fighter, or title.'
        : `${this.match.fighters[w].def.name} wins the match. Choose rematch, change fighter, or title.`;
    }
    return `Round ${this.match.round + 1}. Fight.`;
  }

  enter(cfg) {
    this.cfg = cfg;
    this.match = null;
    const arena = this.s.assets.arena(cfg.arenaId);
    // Without this guard a missing arena throws partway through enter(), leaving
    // `match` null — and step() then throws once per frame, forever. Fail once,
    // loudly, and hand control back instead of spewing.
    if (!arena) {
      console.error(`[fight] no arena data for "${cfg.arenaId}" — returning to select`);
      this.loadError = `Arena "${cfg.arenaId}" failed to load.`;
      return;
    }
    this.loadError = null;
    this.camera.setArena(arena);
    this.controllers[1].source = cfg.mode === 'ai' ? 'ai' : 'keyboard';
    this.ai.setDifficulty(cfg.difficulty || 'fair');
    this.ai.reset();
    this.s.services.ai = this.ai;
    this.match = new Match(
      { p1: cfg.p1, p2: cfg.p2, arena, mode: cfg.mode, difficulty: cfg.difficulty },
      this.controllers, this.s.services);
    for (const f of this.match.fighters) f.scale = this.s.assets.scaleFor(f.id, f.def.renderHeight);
    this.s.parallax.set(arena, this.s.assets.arenaPlates(cfg.arenaId));
    this.hud.reset(this.match);
    this.s.fx.clear();
    this.camera.reset();
    this.vsFrames = 110;
    this.s.music.play('fight');
    this.s.loop.timeScale = 1;
  }

  exit() { this.s.loop.timeScale = 1; }
  resumed() { this.s.music.play('fight'); }

  step(frame) {
    if (!this.match) return;                       // load failed; draw() shows why
    if (this.vsFrames > 0) { this.vsFrames--; return; }
    const m = this.match;
    m.step();

    // Ambient arena motes (code-driven particles, manifest-exempt).
    const amb = m.arena.ambience;
    if (amb && frame % 14 === 0) {
      this.s.fx.ambient(Math.random() * C.VIEW_W, C.GROUND_Y - Math.random() * 260,
        amb.kind === 'firefly' ? C.PALETTE.gold : '#D9C79B');
    }

    // KO slow-motion, then the round/match transition.
    this.s.loop.timeScale = m.slowmo > 0 ? C.KO_SLOWMO_SCALE : 1;
    if (m.phase === PHASE.roundEnd && m.phaseFrame > 70) m.nextRound();
    // Final-10 tempo lift
    this.s.music.setTempoLift(m.phase === PHASE.fight && m.count <= 10 ? 1.14 : 1);
  }

  handleInput() {
    if (!this.match) {                             // load failed — Esc is the only way out
      if (input.anySystem(SYSTEM_KEYS.back)) this.router.go('charselect', this.cfg);
      return;
    }
    if (input.anySystem(SYSTEM_KEYS.pause) && this.match.phase !== PHASE.matchEnd) {
      this.s.audio.pauseOn();
      this.router.push('pause', { fight: this });
      return;
    }
    if (input.wasPressed('F3')) this.s.renderer.showHitboxes = !this.s.renderer.showHitboxes;

    if (this.match.phase === PHASE.matchEnd && this.match.phaseFrame > 40) {
      const nav = readNav();
      // Esc is documented as "pause or back" and works on every other screen, but pause is
      // (correctly) suppressed at matchEnd, and this branch used to handle only up/down/
      // confirm — so Esc was a dead input on the result screen, which is exactly where a
      // player reaches for it. Back out to character select, matching arenaselect's Esc.
      if (input.anySystem(SYSTEM_KEYS.back)) {
        this.s.audio.menuBack();
        this.router.go('charselect', { mode: this.cfg.mode });
        return;
      }
      if (nav.up) this.resultMenu.move(-1);
      if (nav.down) this.resultMenu.move(1);
      if (nav.confirm) {
        this.s.audio.menuConfirm();
        const id = this.resultMenu.selected.id;
        if (id === 'rematch') { this.match.rematch(); this.hud.reset(this.match); this.s.fx.clear(); this.vsFrames = 90; }
        else if (id === 'change') this.router.go('charselect', { mode: this.cfg.mode });
        else this.router.go('title');
      }
    }
  }

  draw(ctx, alpha, dtMs, beneath) {
    const m = this.match;
    if (!m) {
      ctx.fillStyle = C.PALETTE.loam;
      ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
      outlined(ctx, 'ARENA UNAVAILABLE', C.VIEW_W / 2, C.VIEW_H / 2 - 20, 40, { fill: C.PALETTE.red });
      plain(ctx, this.loadError || 'The stage could not be loaded.',
        C.VIEW_W / 2, C.VIEW_H / 2 + 24, 20, { align: 'center', fill: C.PALETTE.linen });
      plain(ctx, 'Press Esc to choose again.', C.VIEW_W / 2, C.VIEW_H / 2 + 58, 18,
        { align: 'center', fill: C.PALETTE.gold });
      return;
    }
    if (!beneath) {
      this.s.fx.update(dtMs);
      this.hud.update(m, dtMs);
      this.camera.update(m.fighters[0], m.fighters[1], this.s.settings.reduceMotion);
    }
    this.s.renderer.drawScene(ctx, m, this.camera, this.s.assets);

    // `beneath` is true whenever another screen is stacked on top of the fight — pause, and
    // How To Play pushed from it or with F1. That screen owns the frame; the fight is only
    // still drawing so the frozen world stays visible behind it. Split the frame in two:
    //
    //   persistent — the arena, the fighters as they stood when time stopped, and the HUD
    //                furniture that frames them (health, meters, timer, name plates). Always
    //                drawn: this is the thing the pause scrim is translucent in order to show.
    //   transient  — announcements, combo counters, the VS card, the round and match result
    //                banners. Drawn only while the fight is the top screen.
    //
    // The split exists because those transients are timed from Match.step(), and pause
    // genuinely halts stepping (quality-bar §4) — so one caught mid-flight does not fade out
    // while paused, it freezes at full opacity and sits there for as long as the player stays
    // in the menu. That shipped as a visible defect: pausing during the round-start transient
    // left the 82px "BRAWL!" painted across "Simulation halted" and straight through the
    // translucent Resume button. The pause scrim is deliberately translucent and How To Play is
    // deliberately opaque, so the fix belongs here, at the source, rather than in either
    // overlay's backdrop. `.forge/pause-overlays.mjs` is the gate that holds it, across all
    // five timings a transient can be in flight at.
    const transients = !beneath;
    this.hud.draw(ctx, m, this.s.assets, this.router.timeMs, transients);

    if (transients) {
      if (this.vsFrames > 0) this.drawVs(ctx);
      if (m.phase === PHASE.matchEnd) this.drawMatchEnd(ctx);
      else if (m.phase === PHASE.roundEnd) this.drawRoundEnd(ctx);
    }
    if (this.s.loop.fps && this.s.settings.showFps) {
      plain(ctx, `${this.s.loop.fps} fps`, C.VIEW_W - 14, 14, 14,
        { align: 'right', fill: C.PALETTE.linen, weight: 'bold' });
    }
  }

  drawVs(ctx) {
    const t = 1 - this.vsFrames / 110;
    ctx.save();
    ctx.globalAlpha = this.vsFrames < 20 ? this.vsFrames / 20 : 1;
    ctx.fillStyle = 'rgba(42,33,24,0.78)';
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    const slide = easeOut(clamp01(t * 2.2));
    const a = FIGHTERS[this.cfg.p1], b = FIGHTERS[this.cfg.p2];
    outlined(ctx, a.name.toUpperCase(), C.VIEW_W * 0.28 - (1 - slide) * 300, 380, 44, { fill: C.P1_COLOR });
    plain(ctx, `“${a.epithet}”`, C.VIEW_W * 0.28 - (1 - slide) * 300, 418, 20, { align: 'center', fill: C.PALETTE.linen });
    outlined(ctx, b.name.toUpperCase(), C.VIEW_W * 0.72 + (1 - slide) * 300, 380, 44, { fill: C.P2_COLOR });
    plain(ctx, `“${b.epithet}”`, C.VIEW_W * 0.72 + (1 - slide) * 300, 418, 20, { align: 'center', fill: C.PALETTE.linen });
    outlined(ctx, 'VS', C.VIEW_W / 2, 380, 84 * (0.6 + slide * 0.4), { fill: C.PALETTE.gold });
    plain(ctx, this.cfg.mode === 'ai'
      ? `CPU — ${(C.AI[this.cfg.difficulty] ?? C.AI.fair).label}` : 'LOCAL VERSUS',
      C.VIEW_W / 2, 500, 20, { align: 'center', fill: C.PALETTE.linen });
    ctx.restore();
  }

  drawRoundEnd(ctx) {
    const m = this.match;
    const w = m.roundResults[m.roundResults.length - 1];
    const txt = w < 0 ? 'DRAW ROUND' : `${m.fighters[w].def.name.toUpperCase()} TAKES THE ROUND`;
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = C.PALETTE.loam;
    ctx.fillRect(0, 330, C.VIEW_W, 120);
    ctx.restore();
    outlined(ctx, txt, C.VIEW_W / 2, 390, 44, { fill: C.PALETTE.gold });
  }

  drawMatchEnd(ctx) {
    const m = this.match;
    const t = clamp01(m.phaseFrame / 40);
    ctx.save();
    ctx.globalAlpha = 0.82 * t;
    ctx.fillStyle = C.PALETTE.loam;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    ctx.restore();

    const win = m.winner;
    const title = win < 0 ? 'A DRAWN MATCH'
      : `${m.fighters[win].def.name.toUpperCase()} WINS`;
    outlined(ctx, title, C.VIEW_W / 2, 150 - (1 - easeOut(t)) * 40, 62,
      { fill: win === 0 ? C.P1_COLOR : win === 1 ? C.P2_COLOR : C.PALETTE.linen, alpha: t });
    if (win >= 0) {
      plain(ctx, `“${m.fighters[win].def.epithet}”`, C.VIEW_W / 2, 196, 22,
        { align: 'center', fill: C.PALETTE.linen, alpha: t });
    }
    plain(ctx, `Rounds ${m.wins[0]} — ${m.wins[1]}     •     Match time ${fmt(m.elapsedSeconds)}`,
      C.VIEW_W / 2, 236, 20, { align: 'center', fill: C.PALETTE.gold, alpha: t });

    if (m.phaseFrame <= 40) return;
    const w = 380, h = 58;
    this.resultMenu.items.forEach((it, i) => {
      const x = (C.VIEW_W - w) / 2, y = 320 + i * (h + 14);
      const on = i === this.resultMenu.index;
      panel(ctx, x, y, w, h, {
        fill: on ? 'rgba(242,193,78,0.24)' : 'rgba(42,33,24,0.9)',
        stroke: on ? C.PALETTE.gold : 'rgba(245,235,216,0.32)', lineWidth: on ? 4 : 2, radius: 12,
      });
      outlined(ctx, it.label, C.VIEW_W / 2, y + h / 2, 26, { fill: on ? C.PALETTE.gold : C.PALETTE.linen });
      if (on) focusRing(ctx, x, y, w, h, this.router.timeMs, 12);
    });
    plain(ctx, 'Enter to confirm  •  ↑ ↓ to choose  •  Esc to change fighter', C.VIEW_W / 2, C.VIEW_H - 44, 17,
      { align: 'center', fill: 'rgba(245,235,216,0.85)' });
  }
}

function fmt(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
