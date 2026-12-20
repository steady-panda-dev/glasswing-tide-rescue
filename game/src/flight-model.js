// The flight model: throttle, bank, pitch, stall, wind, fuel, damage, landing.
// Arcade-honest — speed is life, bank turns you, climbing costs speed.

import { PLANE, WORLD } from './config.js';
import { RUNWAY, WATER_LANE, headingError, stripLocal, terrainHeight } from './world.js';

export function createPlane(start) {
  return {
    x: start.x, y: start.y, alt: start.alt,
    heading: start.heading * Math.PI / 180,
    speed: PLANE.cruiseSpeed,
    throttle: 0.62,
    bank: 0,          // radians, + is right wing down
    pitch: 0,         // -1..1 pilot input, smoothed
    vspeed: 0,        // m/s vertical
    fuel: 100, hull: 100,
    stalled: false, grounded: false, braking: false,
    shake: 0, splash: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Advance the plane one step. `input` is {pitch, roll, throttleDelta, brake}.
// `env` is {wind, gust, time, fuelScale}. Returns event flags for the game.
export function stepFlight(plane, input, env, dt) {
  const events = { stallStart: false, scrape: false, touchdown: null, drowned: false };
  if (plane.grounded) return events;

  // Throttle lever.
  plane.throttle = clamp(plane.throttle + input.throttleDelta * PLANE.throttleRate * dt, 0, 1);
  plane.braking = !!input.brake;

  // Bank follows roll input; the turn comes from the bank, as it should.
  const targetBank = input.roll * 0.95;
  plane.bank = lerp(plane.bank, targetBank, 1 - Math.exp(-3.2 * dt));
  const speedFactor = clamp(plane.speed / PLANE.cruiseSpeed, 0.45, 1.35);
  plane.heading += Math.sin(plane.bank) * PLANE.turnRate * speedFactor * dt
    * (plane.stalled ? 0.45 : 1);

  // Pitch input is smoothed; climbing trades speed, diving buys it back.
  plane.pitch = lerp(plane.pitch, input.pitch, 1 - Math.exp(-4.5 * dt));
  const wasStalled = plane.stalled;
  plane.stalled = plane.speed < PLANE.stallSpeed;
  if (plane.stalled && !wasStalled) events.stallStart = true;

  const engine = plane.fuel > 0 ? plane.throttle : 0;
  const thrust = engine * 34;
  const drag = 0.0038 * plane.speed * plane.speed + (plane.braking ? 7.5 : 0)
    + Math.abs(plane.bank) * 3.2;
  const gravityTrade = -plane.pitch * 17;
  plane.speed = clamp(plane.speed + (thrust - drag + gravityTrade) * dt,
    PLANE.minSpeed, PLANE.maxSpeed + 26);

  // Vertical speed: pitch commands it, lift and stall modify it.
  const lift = clamp((plane.speed - PLANE.stallSpeed) / 40, 0, 1);
  let targetV = plane.pitch * PLANE.climbRate * (0.35 + 0.65 * lift);
  if (plane.stalled) targetV = -13 - (PLANE.stallSpeed - plane.speed) * 0.35;
  if (plane.fuel <= 0) targetV = Math.min(targetV, -4.5); // glide home
  plane.vspeed = lerp(plane.vspeed, targetV, 1 - Math.exp(-2.4 * dt));

  // Wind: steady push plus gust shove, stronger in the storm mission.
  const gustWave = Math.sin(env.time * 0.9 + plane.x * 0.001) * env.gust
    + Math.sin(env.time * 2.7 + plane.y * 0.0016) * env.gust * 0.6;
  const windX = Math.sin(env.windDir) * (env.wind + gustWave);
  const windY = Math.cos(env.windDir) * (env.wind + gustWave);
  plane.shake = lerp(plane.shake, Math.abs(gustWave) / 6 + (plane.stalled ? 0.5 : 0),
    1 - Math.exp(-3 * dt));

  plane.x += (Math.sin(plane.heading) * plane.speed + windX) * dt;
  plane.y += (Math.cos(plane.heading) * plane.speed + windY) * dt;
  plane.alt += plane.vspeed * dt;
  if (plane.alt > WORLD.ceiling) { plane.alt = WORLD.ceiling; plane.vspeed = Math.min(plane.vspeed, 0); }

  // Soft world edge: a gentle turn-back nudge, never a wall.
  const range = Math.hypot(plane.x, plane.y);
  if (range > WORLD.radius) {
    const home = Math.atan2(-plane.x, -plane.y);
    plane.heading += headingError(home, plane.heading) * 0.35 * dt;
  }

  // Fuel burn follows the throttle.
  plane.fuel = Math.max(0, plane.fuel - engine * PLANE.fuelBurn * env.fuelScale * dt);

  // Ground contact: landing, scraping or crashing, judged in one place.
  const ground = terrainHeight(plane.x, plane.y);
  const clearance = plane.alt - ground;
  if (clearance <= 2 && plane.vspeed <= 1) {
    events.touchdown = judgeTouchdown(plane, ground);
    if (events.touchdown.kind === 'crash') {
      plane.hull = 0;
    } else {
      plane.alt = ground + 2;
      plane.grounded = true;
      plane.hull = Math.max(0, plane.hull - events.touchdown.damage);
      if (ground <= 1) plane.splash = 1;
    }
  } else if (clearance < 14 && plane.vspeed < -2) {
    events.scrape = true; // terrain warning territory
  }
  return events;
}

// How a touchdown reads: greased, firm, hard, or a crash. Water is forgiving
// on alignment but not on arrival speed; the strip wants its heading.
export function judgeTouchdown(plane, ground) {
  const onWater = ground <= 1;
  const strip = onWater ? WATER_LANE : RUNWAY;
  const local = stripLocal(strip, plane.x, plane.y);
  const onStrip = Math.abs(local.along) <= strip.length / 2
    && Math.abs(local.across) <= strip.width / 2;
  const alignErr = Math.min(
    Math.abs(headingError(plane.heading, strip.heading)),
    Math.abs(headingError(plane.heading, strip.heading + Math.PI)),
  );
  const sink = -plane.vspeed;
  const bankErr = Math.abs(plane.bank);

  let kind = 'greased', damage = 0, points = 900;
  if (sink > 11 || plane.speed > 104 || bankErr > 0.62 || (!onWater && !onStrip && plane.speed > 62)) {
    kind = 'crash'; damage = 100; points = 0;
  } else if (sink > 6.5 || plane.speed > 86 || bankErr > 0.4) {
    kind = 'hard'; damage = 26; points = 320;
  } else if (sink > 3.6 || plane.speed > 72 || alignErr > 0.35) {
    kind = 'firm'; damage = 8; points = 620;
  }
  if (onStrip && kind !== 'crash') {
    points += Math.round(260 * (1 - Math.abs(local.across) / (strip.width / 2)));
    points += Math.round(180 * (1 - Math.abs(local.along) / (strip.length / 2)));
    if (alignErr < 0.12) points += 160;
  } else if (!onWater && kind !== 'crash') {
    points = Math.round(points * 0.45); // a field landing: alive, not pretty
  }
  return { kind, damage, points, onStrip, onWater, sink, speed: plane.speed, alignErr };
}

// A supply pod leaves with the plane's velocity and falls under gravity.
export function stepPod(pod, dt) {
  pod.vz -= 22 * dt;
  pod.x += pod.vx * dt;
  pod.y += pod.vy * dt;
  pod.alt += pod.vz * dt;
  pod.spin += dt * 2.4;
  const ground = terrainHeight(pod.x, pod.y);
  if (pod.alt <= ground + 1) {
    pod.alt = ground + 1;
    pod.landed = true;
    pod.splash = ground <= 1;
  }
  return pod;
}

export function launchPod(plane) {
  return {
    x: plane.x, y: plane.y, alt: plane.alt - 4,
    vx: Math.sin(plane.heading) * plane.speed * 0.92,
    vy: Math.cos(plane.heading) * plane.speed * 0.92,
    vz: plane.vspeed - 2,
    spin: 0, landed: false, splash: false, judged: false,
  };
}

// Distance and bearing from the plane to a point, for HUD and objectives.
export function navTo(plane, x, y, alt = 0) {
  const dx = x - plane.x, dy = y - plane.y;
  return {
    distance: Math.hypot(dx, dy),
    dist3d: Math.hypot(dx, dy, alt - plane.alt),
    bearing: Math.atan2(dx, dy),
    relative: headingError(Math.atan2(dx, dy), plane.heading),
  };
}
