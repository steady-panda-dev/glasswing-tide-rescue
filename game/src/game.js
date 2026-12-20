// Game state and rules: missions, objectives, scoring, winch, pods, endings.
// Rendering reads this state; input and the flight model feed it.

import { MISSIONS, PALETTES, WORLD, gradeFor } from './config.js';
import { createPlane, launchPod, navTo, stepFlight, stepPod } from './flight-model.js';
import { terrainHeight } from './world.js';

const SAVE_KEY = 'glasswing-tide-rescue-v1';

export function createGame(audio) {
  const save = loadSave();
  const game = {
    screen: 'title',           // title | brief | play | pause | help | results
    helpReturn: 'title',
    selected: Math.min(save.unlocked, MISSIONS.length - 1),
    unlocked: save.unlocked,
    best: save.best,
    missionIndex: 0,
    mission: MISSIONS[0],
    palette: PALETTES[MISSIONS[0].palette],
    plane: createPlane(MISSIONS[0].start),
    objectives: [],
    objectiveIndex: 0,
    score: 0, combo: 0, comboTimer: 0,
    timeLeft: 0, elapsed: 0,
    podsLeft: 0, pods: [],
    survivors: 0, rescuedTotal: 0,
    winch: { active: false, progress: 0 },
    message: null,
    result: null,
    terrainWarning: false,
    inputUsingTouch: false,
    muted: false,
    shotMode: null,
    stats: freshStats(),
    audio,
  };
  setupMission(game, game.selected, true);
  game.screen = 'title';
  return game;
}

function freshStats() {
  return {
    rings: 0, ringsPerfect: 0, podsDropped: 0, podsGood: 0,
    rescues: 0, landing: null, maxCombo: 0,
  };
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        unlocked: Math.max(0, Math.min(MISSIONS.length - 1, parsed.unlocked || 0)),
        best: parsed.best || {},
      };
    }
  } catch { /* private mode: fly without a logbook */ }
  return { unlocked: 0, best: {} };
}

function storeSave(game) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ unlocked: game.unlocked, best: game.best }));
  } catch { /* ignore */ }
}

export function setupMission(game, index, backdropOnly = false) {
  game.missionIndex = index;
  game.mission = MISSIONS[index];
  game.palette = PALETTES[game.mission.palette];
  game.plane = createPlane(game.mission.start);
  game.plane.fuel = game.mission.fuel;
  game.objectives = game.mission.objectives.map((obj) => ({
    kind: obj.kind, label: obj.label,
    x: obj.at[0], y: obj.at[1], alt: obj.at[2],
    done: false,
  }));
  game.objectiveIndex = 0;
  game.score = 0;
  game.combo = 0;
  game.comboTimer = 0;
  game.timeLeft = game.mission.time;
  game.elapsed = 0;
  game.podsLeft = game.mission.pods;
  game.pods = [];
  game.survivors = 0;
  game.winch = { active: false, progress: 0 };
  game.message = null;
  game.result = null;
  game.terrainWarning = false;
  game.stats = freshStats();
  if (!backdropOnly) game.screen = 'brief';
}

export function startFlying(game) {
  game.screen = 'play';
  say(game, game.mission.name, game.objectives[0]?.label || '', 3.2);
  game.audio.unlock();
}

function say(game, text, sub = '', seconds = 2.6) {
  game.message = { text, sub, until: game.elapsed + seconds };
}

function award(game, points, label) {
  game.combo = Math.min(9, game.combo + 1);
  game.comboTimer = 14;
  game.stats.maxCombo = Math.max(game.stats.maxCombo, game.combo);
  const total = Math.round(points * (1 + (game.combo - 1) * 0.18));
  game.score += total;
  return { total, label };
}

function completeObjective(game, headline, sub) {
  const obj = game.objectives[game.objectiveIndex];
  if (obj) obj.done = true;
  game.objectiveIndex += 1;
  const next = game.objectives[game.objectiveIndex];
  say(game, headline, next ? `${sub}  ·  Next: ${next.label}` : sub, 3.4);
}

// One simulation step while flying. `input` comes from input.js.
export function stepGame(game, input, dt) {
  if (game.screen !== 'play') return;
  game.elapsed += dt;
  game.timeLeft -= dt;
  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 0;
  }
  if (game.message && game.elapsed > game.message.until) game.message = null;

  const env = {
    wind: game.mission.wind * 0.52,
    gust: game.mission.gust,
    windDir: 2.35,
    time: game.elapsed,
    fuelScale: 1,
  };
  const events = stepFlight(game.plane, input, env, dt);
  game.plane.splash = Math.max(0, game.plane.splash - dt * 0.7);

  const ground = terrainHeight(game.plane.x, game.plane.y);
  game.terrainWarning = !game.plane.grounded
    && game.plane.alt - ground < 46 && game.plane.vspeed < -3.5 && ground > 24;

  if (events.stallStart) game.audio.stall();
  if (events.scrape && Math.random() < dt * 2.2) game.audio.scrape();

  stepPods(game, dt);
  stepObjective(game, dt);

  if (events.touchdown) {
    game.audio.touchdown(events.touchdown.kind);
    if (events.touchdown.onWater && events.touchdown.kind !== 'crash') game.audio.splash();
    finishLanding(game, events.touchdown);
    return;
  }
  if (game.plane.hull <= 0) {
    finishMission(game, false, 'She broke up', 'The hull gave out over the archipelago.');
    return;
  }
  if (game.timeLeft <= 0) {
    finishMission(game, false, 'Out of daylight', 'The harbour lights came on without you.');
  }
}

function stepObjective(game, dt) {
  const obj = game.objectives[game.objectiveIndex];
  game.winch.active = false;
  if (!obj) return;
  const plane = game.plane;
  const nav = navTo(plane, obj.x, obj.y, obj.alt);

  if (obj.kind === 'ring') {
    // Threading the hoop: close in 3D, with a centre-accuracy bonus.
    if (nav.dist3d < WORLD.ringRadius * 0.92) {
      const accuracy = Math.max(0, 1 - nav.dist3d / WORLD.ringRadius);
      const perfect = accuracy > 0.72;
      const { total } = award(game, 420 + accuracy * 520, 'ring');
      game.stats.rings += 1;
      if (perfect) game.stats.ringsPerfect += 1;
      game.audio.ring(game.combo);
      completeObjective(game, perfect ? 'Dead centre!' : 'Ring threaded',
        `+${total}${perfect ? ' · perfect line' : ''}`);
    } else if (nav.distance < 130 && Math.abs(plane.alt - obj.alt) > WORLD.ringRadius * 1.5) {
      // Flew past it high or low: a gentle nudge, combo cools.
      if (!obj.nudged || game.elapsed - obj.nudged > 9) {
        obj.nudged = game.elapsed;
        say(game, plane.alt > obj.alt ? 'Too high for the ring' : 'Too low for the ring',
          'Circle back and line up on the hoop', 2.4);
      }
    }
  } else if (obj.kind === 'rescue') {
    const inBox = nav.distance < WORLD.rescueRadius
      && plane.alt < WORLD.rescueCeiling
      && plane.speed < 58;
    if (inBox) {
      game.winch.active = true;
      game.winch.progress += dt / WORLD.rescueSeconds;
      if (Math.random() < dt * 3) game.audio.winchTick(game.winch.progress);
      if (game.winch.progress >= 1) {
        game.winch.progress = 0;
        game.winch.active = false;
        game.survivors += 3;
        game.stats.rescues += 1;
        const { total } = award(game, 1150, 'rescue');
        game.audio.rescued();
        completeObjective(game, 'Crew aboard!', `+${total} · three souls safe — land gently`);
      }
    } else {
      game.winch.progress = Math.max(0, game.winch.progress - dt * 0.22);
      if (nav.distance < WORLD.rescueRadius * 1.7 && plane.speed >= 58
        && (!obj.nudged || game.elapsed - obj.nudged > 8)) {
        obj.nudged = game.elapsed;
        say(game, 'Too fast to winch', 'Slow below 110 knots, low over the boat', 2.4);
      }
    }
  }
  // drop and land objectives resolve in stepPods / finishLanding.
}

function stepPods(game, dt) {
  for (const pod of game.pods) {
    if (!pod.landed) stepPod(pod, dt);
    if (pod.landed && !pod.judged) {
      pod.judged = true;
      const obj = game.objectives[game.objectiveIndex];
      if (obj && obj.kind === 'drop') {
        const miss = Math.hypot(pod.x - obj.x, pod.y - obj.y);
        if (miss <= WORLD.dropRadius) {
          const accuracy = 1 - miss / WORLD.dropRadius;
          const { total } = award(game, 560 + accuracy * 640, 'drop');
          game.stats.podsGood += 1;
          game.audio.podLanded(true);
          completeObjective(game, miss < 34 ? 'On the mark!' : 'Pod delivered',
            `+${total} · ${Math.round(miss)} m from the mark`);
        } else {
          game.combo = 0;
          game.audio.podLanded(false);
          say(game, pod.splash ? 'Pod in the sea' : 'Pod wide of the mark',
            `${Math.round(miss)} m off · ${game.podsLeft} pods left`, 2.8);
          if (game.podsLeft <= 0) {
            finishMission(game, false, 'Out of pods', 'The village still waits for supplies.');
          }
        }
      } else {
        game.audio.podLanded(false);
      }
    }
  }
  game.pods = game.pods.filter((pod) => !pod.landed || !pod.judged || game.elapsed < (pod.judgedAt || 0) + 20);
}

export function dropPod(game) {
  if (game.screen !== 'play' || game.plane.grounded) return false;
  if (game.podsLeft <= 0) {
    say(game, 'No pods left', 'The rack is empty', 1.8);
    return false;
  }
  game.podsLeft -= 1;
  game.stats.podsDropped += 1;
  game.pods.push(launchPod(game.plane));
  game.audio.drop();
  return true;
}

function finishLanding(game, touchdown) {
  game.stats.landing = touchdown;
  const obj = game.objectives[game.objectiveIndex];
  const wasFinal = obj && obj.kind === 'land' && game.objectiveIndex === game.objectives.length - 1;
  if (touchdown.kind === 'crash') {
    finishMission(game, false, touchdown.onWater ? 'She cartwheeled' : 'Heavy arrival',
      `Touched at ${Math.round(touchdown.speed * 1.944)} knots, sinking ${Math.round(touchdown.sink * 197)} ft/min.`);
    return;
  }
  const { total } = award(game, touchdown.points, 'landing');
  const word = { greased: 'Greased it on', firm: 'Firm but fine', hard: 'Hard arrival' }[touchdown.kind];
  if (wasFinal) {
    obj.done = true;
    game.objectiveIndex += 1;
    const timeBonus = Math.round(Math.max(0, game.timeLeft) * 4);
    const fuelBonus = Math.round(game.plane.fuel * 5);
    const hullBonus = Math.round(game.plane.hull * 4);
    game.score += timeBonus + fuelBonus + hullBonus;
    finishMission(game, true, word, `Landing +${total}`, { timeBonus, fuelBonus, hullBonus });
  } else {
    // Landed early with work still out there: mission ends, partial credit.
    finishMission(game, false, 'Down safe, job unfinished',
      `${word} (+${total}), but objectives remained.`);
  }
}

function finishMission(game, success, headline, detail, bonuses = {}) {
  const maxScore = game.objectives.length * 1150 + 1600;
  const ratio = Math.max(0, Math.min(1, game.score / maxScore)) * (success ? 1 : 0.72);
  const band = gradeFor(ratio);
  const lines = [
    ['Objectives', `${game.objectives.filter((o) => o.done).length} / ${game.objectives.length}`],
    ['Rings threaded', `${game.stats.rings}${game.stats.ringsPerfect ? ` (${game.stats.ringsPerfect} dead centre)` : ''}`],
  ];
  if (game.stats.podsDropped > 0) lines.push(['Pods on target', `${game.stats.podsGood} / ${game.stats.podsDropped}`]);
  if (game.stats.rescues > 0) lines.push(['Souls rescued', String(game.survivors)]);
  if (game.stats.landing) {
    const l = game.stats.landing;
    lines.push(['Landing', `${l.kind} · ${Math.round(l.speed * 1.944)} kt · ${l.onStrip ? 'on the strip' : l.onWater ? 'on the water' : 'in a field'}`]);
  }
  if (bonuses.timeBonus) lines.push(['Time bonus', `+${bonuses.timeBonus}`]);
  if (bonuses.fuelBonus) lines.push(['Fuel bonus', `+${bonuses.fuelBonus}`]);
  if (bonuses.hullBonus) lines.push(['Hull bonus', `+${bonuses.hullBonus}`]);
  lines.push(['Best combo', `×${Math.max(1, game.stats.maxCombo)}`]);
  lines.push(['Detail', detail.length > 44 ? detail.slice(0, 44) + '…' : detail]);

  game.result = {
    success, headline, detail,
    grade: success ? band.grade : (ratio > 0.3 ? 'C' : 'D'),
    gradeWord: success ? band.word : 'The tide forgives you — fly it again',
    lines,
  };
  game.screen = 'results';
  if (success) {
    game.audio.fanfare(game.result.grade);
    game.unlocked = Math.max(game.unlocked, Math.min(MISSIONS.length - 1, game.missionIndex + 1));
    const prev = game.best[game.mission.id];
    if (!prev || game.score > prev.score) {
      game.best[game.mission.id] = { score: game.score, grade: game.result.grade };
    }
    storeSave(game);
  } else {
    game.audio.fail();
  }
}

// Menu and screen actions, shared by keyboard, mouse and touch.
export function handleAction(game, action) {
  game.audio.unlock();
  switch (game.screen) {
    case 'title':
      if (action === 'confirm' || action === 'drop') {
        if (game.selected <= game.unlocked) {
          setupMission(game, game.selected);
          game.audio.click();
        }
      } else if (action === 'help') { game.helpReturn = 'title'; game.screen = 'help'; }
      else if (action === 'mute') toggleMute(game);
      break;
    case 'brief':
      if (action === 'confirm' || action === 'drop') startFlying(game);
      else if (action === 'pause') { game.screen = 'title'; }
      break;
    case 'play':
      if (action === 'drop') dropPod(game);
      else if (action === 'pause') game.screen = 'pause';
      else if (action === 'mute') toggleMute(game);
      else if (action === 'help') { game.helpReturn = 'play'; game.screen = 'help'; }
      break;
    case 'pause':
      if (action === 'pause' || action === 'confirm') game.screen = 'play';
      else if (action === 'restartKey') { setupMission(game, game.missionIndex); startFlying(game); }
      else if (action === 'help') { game.helpReturn = 'pause'; game.screen = 'help'; }
      else if (action === 'mute') toggleMute(game);
      break;
    case 'help':
      if (action === 'help' || action === 'pause' || action === 'confirm') game.screen = game.helpReturn;
      break;
    case 'results':
      if (action === 'confirm') {
        if (game.result?.success && game.missionIndex < MISSIONS.length - 1) {
          game.selected = game.missionIndex + 1;
          setupMission(game, game.selected);
        } else {
          setupMission(game, game.missionIndex);
          startFlying(game);
        }
      } else if (action === 'restartKey') {
        setupMission(game, game.missionIndex);
        startFlying(game);
      }
      break;
    default:
      break;
  }
}

function toggleMute(game) {
  game.muted = game.audio.toggleMute();
}

export function selectMission(game, delta) {
  if (game.screen !== 'title') return;
  const next = Math.max(0, Math.min(MISSIONS.length - 1, game.selected + delta));
  if (next !== game.selected) {
    game.selected = next;
    setupMission(game, next, true);
    game.screen = 'title';
    game.audio.click();
  }
}

export function abandonToBoard(game) {
  game.selected = game.missionIndex;
  setupMission(game, game.missionIndex, true);
  game.screen = 'title';
}
