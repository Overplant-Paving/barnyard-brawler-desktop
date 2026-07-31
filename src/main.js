// Bootstrap: canvas + DPR sizing, the preload gate, service wiring, and the
// screen router. Everything downstream assumes a 1536x864 world.

import * as C from './config.js';
import { Assets } from './asset-index.js';
import { Loop } from './core/loop.js';
import * as input from './core/input.js';
import * as pads from './core/gamepad.js';
import { Controller } from './core/input.js';
import { SYSTEM_KEYS } from './core/bindings.js';
import * as storage from './core/storage.js';
import { Audio } from './audio/synth.js';
import { Music } from './audio/music.js';
import { FX } from './render/fx.js';
import { Parallax } from './render/parallax.js';
import { Renderer } from './render/renderer.js';
import { Router } from './ui/router.js';
import { TitleScreen } from './ui/title.js';
import { CharSelectScreen } from './ui/charselect.js';
import { ArenaSelectScreen } from './ui/arenaselect.js';
import { FightScreen } from './ui/fight.js';
import { PauseScreen } from './ui/pause.js';
import { HowToScreen } from './ui/howto.js';
import { SettingsScreen, DEFAULT_SETTINGS } from './ui/settings.js';
import { outlined, plain, panel } from './render/text.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

// ─────────────────────────────────────────────────────────── canvas + DPR
function resize() {
  const dpr = Math.min(C.MAX_DPR, window.devicePixelRatio || 1);
  canvas.width = Math.round(C.VIEW_W * dpr);
  canvas.height = Math.round(C.VIEW_H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Letterboxed fit, preserving 16:9.
  const vw = window.innerWidth, vh = window.innerHeight;
  const scale = Math.min(vw / C.VIEW_W, vh / C.VIEW_H);
  canvas.style.width = `${Math.floor(C.VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(C.VIEW_H * scale)}px`;

  const notice = document.getElementById('orientation-notice');
  if (notice) notice.hidden = !(vw < 900 || vh > vw);
}
window.addEventListener('resize', resize);
resize();

// ───────────────────────────────────────────────────────────────── services
const settings = storage.load(C.STORAGE_KEYS.settings, DEFAULT_SETTINGS);
const audio = new Audio();
const music = new Music(audio);
const fx = new FX();
const parallax = new Parallax();
const renderer = new Renderer(parallax, fx);
const assets = new Assets();
const controllers = [new Controller(0, 'keyboard'), new Controller(1, 'keyboard')];

function applyMotion() {
  const sys = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  fx.reduceMotion = settings.reduceMotion === null ? !!sys : !!settings.reduceMotion;
}
applyMotion();

const services = {
  audio, music, fx, parallax, renderer, assets, settings, applyMotion,
  loop: null, renderer_: renderer,
  // The object Match receives — kept flat so Match never reaches into the app.
  services: { fx, audio, assets: null, ai: null },
};

const router = new Router(services);
let loop = null;
let ready = false;
let loadPct = 0;
let loadLabel = 'starting';
let fatal = null;

// ───────────────────────────────────────────────────────────── loading screen
function drawLoading() {
  ctx.fillStyle = C.PALETTE.loam;
  ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
  outlined(ctx, C.TITLE, C.VIEW_W / 2, C.VIEW_H / 2 - 70, 72, { fill: C.PALETTE.gold });
  plain(ctx, C.EDITION, C.VIEW_W / 2, C.VIEW_H / 2 - 18, 22,
    { align: 'center', fill: C.PALETTE.linen, weight: 'bold' });
  const w = 620, x = (C.VIEW_W - w) / 2, y = C.VIEW_H / 2 + 40;
  ctx.strokeStyle = C.PALETTE.linen;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, 22);
  ctx.fillStyle = C.PALETTE.gold;
  ctx.fillRect(x + 3, y + 3, (w - 6) * loadPct, 16);
  plain(ctx, `loading ${loadLabel}…`, C.VIEW_W / 2, y + 52, 17,
    { align: 'center', fill: C.PALETTE.linen });
}

function drawFatal() {
  ctx.fillStyle = C.PALETTE.loam;
  ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
  panel(ctx, 200, 260, C.VIEW_W - 400, 300, { fill: 'rgba(0,0,0,0.6)', stroke: C.PALETTE.red });
  outlined(ctx, 'ASSET LOAD FAILED', C.VIEW_W / 2, 320, 40, { fill: C.PALETTE.red });
  plain(ctx, String(fatal && fatal.message || fatal), C.VIEW_W / 2, 380, 18,
    { align: 'center', fill: C.PALETTE.linen });
  plain(ctx, 'Run the game from a static web server, e.g.  python -m http.server 8000',
    C.VIEW_W / 2, 430, 17, { align: 'center', fill: C.PALETTE.gold });
  plain(ctx, 'Opening index.html directly with file:// will not work — fetch() is blocked.',
    C.VIEW_W / 2, 462, 16, { align: 'center', fill: 'rgba(245,235,216,0.75)' });
}

// ─────────────────────────────────────────────────────────────────── boot
async function boot() {
  input.installKeyboard(window);
  pads.install();
  try {
    await assets.load((p, label) => { loadPct = p; loadLabel = label; drawLoading(); });
  } catch (err) {
    console.error(err);
    fatal = err;
    drawFatal();
    return;
  }
  assets.wireFX(fx);
  services.services.assets = assets;
  services.services.fx = fx;
  services.services.audio = audio;

  router
    .add('title', new TitleScreen(services))
    .add('charselect', new CharSelectScreen(services))
    .add('arenaselect', new ArenaSelectScreen(services))
    .add('fight', new FightScreen(services, controllers))
    .add('pause', new PauseScreen(services))
    .add('howto', new HowToScreen(services))
    .add('settings', new SettingsScreen(services));

  loop = new Loop(step, draw);
  services.loop = loop;
  ready = true;
  router.go('title');
  loop.start();

  // Read-only test seam for the Chromium playtest driver (.forge/playtest.mjs).
  // Exposes state only — the driver still plays the game with real key events.
  Object.defineProperty(window, '__bb', {
    value: {
      router, assets, audio, settings, renderer,
      get loop() { return loop; },
      get match() { return router.screens.get('fight')?.match ?? null; },
    },
    configurable: true,
  });
}

// ────────────────────────────────────────────────────────────── main loop
function step(frame) {
  pads.poll();
  controllers[0].sample(0);
  controllers[1].sample(1);
  router.step(frame);
}

function draw(alpha, dtMs) {
  if (fatal) { drawFatal(); return; }
  if (!ready) { drawLoading(); return; }
  ctx.fillStyle = C.PALETTE.loam;
  ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);

  // System keys are read once per rendered frame, before screens see input.
  if (input.anySystem(SYSTEM_KEYS.mute)) {
    const muted = audio.toggleMute();
    router.announce(muted ? 'Audio muted' : 'Audio unmuted');
  }
  if (input.wasPressed('F1') && router.currentName !== 'howto') router.push('howto');

  router.handleInput();
  input.clearEdges();

  if (router.currentName !== 'fight') fx.update(dtMs);
  router.draw(ctx, alpha, dtMs);

  if (audio.settings.muted) {
    plain(ctx, 'MUTED', C.VIEW_W - 18, 22, 15,
      { align: 'right', fill: C.PALETTE.red, weight: 'bold' });
  }
}

// AudioContext must be created from a user gesture.
function unlockAudio() {
  audio.init();
  audio.resume();
  if (audio.ready && !music.timer) music.play(router.currentName === 'fight' ? 'fight' : 'menu');
}
for (const ev of ['pointerdown', 'keydown']) {
  window.addEventListener(ev, unlockAudio, { once: false });
}
window.addEventListener('focus', () => audio.resume());

boot();
