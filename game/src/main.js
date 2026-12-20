// Boot, main loop, camera and screenshot staging for Glasswing Tide Rescue.
// The world rolls against the plane's bank; the instruments stay level.

import { MISSIONS } from './config.js';
import { createAudio } from './audio.js';
import {
  abandonToBoard, createGame, handleAction, selectMission, setupMission, startFlying, stepGame,
} from './game.js';
import { createInput } from './input.js';
import { drawAircraft, drawAircraftShadow } from './render-aircraft.js';
import {
  drawBriefing, drawHelp, drawHud, drawPause, drawResults, drawTitleScreen, missionCardRect,
} from './render-hud.js';
import { drawSky } from './render-sky.js';
import { drawSea, drawWorld } from './render-world.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
const audio = createAudio();
const game = createGame(audio);

let viewW = 1280, viewH = 720, dpr = 1;
let viewTime = 0;
let suppressDropUntil = 0;

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
}
window.addEventListener('resize', resize);
resize();

const input = createInput(canvas, {
  onAction(action) {
    if (action === 'drop' && performance.now() < suppressDropUntil) return;
    handleAction(game, action);
  },
  onWheel(delta) {
    if (game.screen === 'play') {
      game.plane.throttle = Math.max(0, Math.min(1, game.plane.throttle + delta));
    }
  },
  onTouchThrottle(value) {
    game.inputUsingTouch = true;
    if (game.screen === 'play') game.plane.throttle = value;
  },
  onPointer(point, phase) {
    if (phase !== 'down') return;
    handleMenuTap(point);
  },
});

function handleMenuTap(point) {
  const view = makeView();
  const px = point.px, py = point.py;
  if (game.screen === 'title') {
    for (let i = 0; i < MISSIONS.length; i++) {
      const rect = missionCardRect(view, i);
      if (px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h) {
        suppressDropUntil = performance.now() + 450;
        if (game.selected === i && i <= game.unlocked) {
          setupMission(game, i);
          audio.click();
        } else if (i !== game.selected) {
          selectMission(game, i - game.selected);
        }
        return;
      }
    }
  } else if (game.screen === 'brief') {
    suppressDropUntil = performance.now() + 450;
    startFlying(game);
  } else if (game.screen === 'results') {
    suppressDropUntil = performance.now() + 450;
    handleAction(game, 'confirm');
  } else if (game.screen === 'pause') {
    suppressDropUntil = performance.now() + 450;
    game.screen = 'play';
  } else if (game.screen === 'help') {
    suppressDropUntil = performance.now() + 450;
    game.screen = game.helpReturn;
  }
}

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyQ' && ['play', 'pause', 'results'].includes(game.screen)) {
    abandonToBoard(game);
    return;
  }
  if (game.screen !== 'title') return;
  if (event.code === 'ArrowRight' || event.code === 'KeyD') selectMission(game, 1);
  else if (event.code === 'ArrowLeft' || event.code === 'KeyA') selectMission(game, -1);
  else if (event.code === 'ArrowDown' || event.code === 'KeyS') selectMission(game, 3);
  else if (event.code === 'ArrowUp' || event.code === 'KeyW') selectMission(game, -3);
});

function makeView() {
  const plane = game.plane;
  return {
    w: viewW, h: viewH,
    cx: viewW / 2,
    horizon: viewH * 0.452 - plane.vspeed * 1.1,
    focal: viewH * 1.04 * (1 + Math.max(0, plane.speed - 80) / 420),
    plane,
    palette: game.palette,
    time: viewTime,
    sunScreen: null,
  };
}

function render() {
  const view = makeView();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Sky and world roll against the bank; a slight overscale hides corners.
  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.rotate(-game.plane.bank * 0.60);
  ctx.scale(1.14, 1.14);
  ctx.translate(-viewW / 2, -viewH / 2);
  drawSky(ctx, view);
  drawSea(ctx, view);
  drawWorld(ctx, view, game);
  drawAircraftShadow(ctx, view);
  ctx.restore();

  drawAircraft(ctx, view, game);
  if (game.screen !== 'title') drawHud(ctx, view, game);
  if (game.screen === 'title') drawTitleScreen(ctx, view, game);
  else if (game.screen === 'brief') drawBriefing(ctx, view, game);
  else if (game.screen === 'pause') drawPause(ctx, view, game);
  else if (game.screen === 'help') drawHelp(ctx, view);
  else if (game.screen === 'results') drawResults(ctx, view, game);
}

let last = performance.now();
let statusTimer = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  viewTime += dt;

  if (!game.shotMode) {
    if (game.screen === 'play') {
      const axes = input.read();
      game.inputUsingTouch = input.state.usingTouch;
      // Two physics substeps keep the stall and landing honest at low fps.
      stepGame(game, axes, dt / 2);
      stepGame(game, axes, dt / 2);
    } else if (game.screen === 'title' || game.screen === 'brief') {
      // Living backdrop: she circles the home island behind the panels.
      game.elapsed += dt;
      const plane = game.plane;
      plane.heading += dt * 0.055;
      plane.bank += (0.30 - plane.bank) * dt * 1.6;
      plane.pitch += (0.05 - plane.pitch) * dt * 1.6;
      plane.x += Math.sin(plane.heading) * plane.speed * dt;
      plane.y += Math.cos(plane.heading) * plane.speed * dt;
      plane.alt += Math.sin(viewTime * 0.24) * dt * 7;
    }
  }
  audio.update(game.plane, game.screen === 'play', dt);
  render();

  statusTimer -= dt;
  if (statusTimer <= 0) {
    statusTimer = 1.2;
    const obj = game.objectives[game.objectiveIndex];
    statusEl.textContent = game.screen === 'play' && obj
      ? `${game.mission.name}. Objective: ${obj.label}. Score ${game.score}.`
      : `Glasswing Tide Rescue, ${game.screen} screen.`;
  }
}

// Screenshot scenes (?shot=cover|storm|landing|board): the real game staged
// at a dramatic moment, frozen so the frame is the same every run.
function stageShot(name) {
  game.shotMode = name;
  if (name === 'storm' || name === 'play') {
    setupMission(game, 3);
    startFlying(game);
    game.objectives.forEach((obj, i) => { obj.done = i < 3; });
    game.objectiveIndex = 3;
    const target = game.objectives[3];
    game.plane.x = target.x - 195;
    game.plane.y = target.y - 330;
    game.plane.alt = 92;
    game.plane.heading = Math.atan2(target.x - game.plane.x, target.y - game.plane.y);
    game.plane.speed = 49;
    game.plane.throttle = 0.44;
    game.plane.bank = 0.34;
    game.plane.pitch = -0.08;
    game.plane.fuel = 61;
    game.score = 3840; game.combo = 4; game.timeLeft = 151;
    game.winch = { active: true, progress: 0.62 };
    game.message = { text: 'Winching in the squall', sub: 'Hold her steady over the yacht', until: 1e9 };
  } else if (name === 'landing' || name === 'end') {
    setupMission(game, 4);
    startFlying(game);
    game.objectives.forEach((obj, i) => { obj.done = i < 4; });
    game.objectiveIndex = 4;
    game.plane.x = -650;
    game.plane.y = -950;
    game.plane.alt = 212;
    game.plane.heading = 40 * Math.PI / 180;
    game.plane.speed = 47;
    game.plane.throttle = 0.36;
    game.plane.bank = -0.10;
    game.plane.pitch = -0.16;
    game.plane.vspeed = -3.4;
    game.plane.fuel = 44;
    game.survivors = 0;
    game.score = 5210; game.combo = 5; game.timeLeft = 118;
    game.message = { text: 'Strip lights in sight', sub: 'Slow, level, gentle — bring her home', until: 1e9 };
  } else if (name === 'brief') {
    setupMission(game, 3);
    game.screen = 'brief';
    game.plane.x = -900; game.plane.y = -1500; game.plane.alt = 340;
    game.plane.heading = 0.72; game.plane.bank = 0.30; game.plane.speed = 84;
  } else if (name === 'results') {
    setupMission(game, 3);
    game.objectives.forEach((obj) => { obj.done = true; });
    game.objectiveIndex = game.objectives.length;
    game.score = 6840; game.combo = 6; game.survivors = 2;
    game.stats = {
      rings: 2, ringsPerfect: 1, podsDropped: 1, podsGood: 1, rescues: 1,
      maxCombo: 6, landing: { kind: 'greased', speed: 47, onStrip: true, onWater: false },
    };
    game.result = {
      success: true, headline: 'Greased it on', detail: 'Storm line flown, yacht crew safe',
      grade: 'S', gradeWord: 'Harbour legend',
      lines: [
        ['Objectives', '5 / 5'],
        ['Rings threaded', '2 (1 dead centre)'],
        ['Pods on target', '1 / 1'],
        ['Souls rescued', '2'],
        ['Landing', 'greased · 91 kt · on the strip'],
        ['Time bonus', '+420'],
        ['Fuel bonus', '+260'],
        ['Hull bonus', '+380'],
        ['Best combo', '×6'],
      ],
    };
    game.screen = 'results';
    game.plane.x = -900; game.plane.y = -1500; game.plane.alt = 340;
    game.plane.heading = 0.72; game.plane.bank = 0.30; game.plane.speed = 84;
  } else if (name === 'board') {
    game.unlocked = MISSIONS.length - 1;
    game.best = {
      'first-light': { score: 6120, grade: 'S' },
      'supply-run': { score: 5480, grade: 'A' },
      'winch-work': { score: 5910, grade: 'A' },
      'storm-line': { score: 4730, grade: 'B' },
    };
    game.selected = 5;
    setupMission(game, 5, true);
    game.screen = 'title';
    game.plane.x = -900; game.plane.y = -1500; game.plane.alt = 340;
    game.plane.heading = 0.72; game.plane.bank = 0.30; game.plane.speed = 84;
  } else {
    // cover / start: dawn, ring dead ahead, home island and strip beyond.
    setupMission(game, 0);
    startFlying(game);
    const ring = game.objectives[0];
    game.plane.x = ring.x - 430;
    game.plane.y = ring.y - 640;
    game.plane.alt = ring.alt - 14;
    game.plane.heading = Math.atan2(ring.x - game.plane.x, ring.y - game.plane.y);
    game.plane.speed = 82;
    game.plane.throttle = 0.68;
    game.plane.bank = 0.22;
    game.plane.pitch = 0.10;
    game.plane.fuel = 88;
    game.score = 1240; game.combo = 2; game.timeLeft = 207;
    game.message = { text: 'First Light Rounds', sub: 'Thread the ring over Gull Rock', until: 1e9 };
  }
  game.elapsed = 42;
  viewTime = 42;
}

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) stageShot(shot);

// A small handle for play-testing and screenshot tooling.
window.__glasswing = { game, stageShot, setupMission, startFlying, stepGame };

requestAnimationFrame(frame);
