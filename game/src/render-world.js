// World rendering: sea, islands, runway, rings, boats, clouds and weather.
// A chase camera with a simple pinhole projection; everything is drawn far
// to near so the archipelago layers like a real place.

import { WORLD } from './config.js';
import { ISLANDS, LIGHTHOUSES, RUNWAY, SCENERY, WATER_LANE, runwayEnds } from './world.js';

// Project a world point. Returns null behind the camera.
export function project(view, x, y, alt = 0) {
  const { plane } = view;
  const dx = x - plane.x, dy = y - plane.y;
  const sin = Math.sin(plane.heading), cos = Math.cos(plane.heading);
  const forward = dx * sin + dy * cos;
  if (forward < 18) return null;
  const right = dx * cos - dy * sin;
  const scale = view.focal / forward;
  return {
    x: view.cx + right * scale,
    y: view.horizon - (alt - plane.alt) * scale + plane.pitch * view.h * 0.055,
    scale, forward, right,
  };
}

export function drawSea(ctx, view) {
  const { w, h, horizon, palette, plane, time } = view;
  const grad = ctx.createLinearGradient(0, horizon, 0, h);
  grad.addColorStop(0, palette.seaFar);
  grad.addColorStop(0.35, palette.seaNear);
  grad.addColorStop(1, shade(palette.seaNear, -26));
  ctx.fillStyle = grad;
  ctx.fillRect(0, horizon, w, h - horizon);

  // Sun glitter: a shimmering lane under the sun's azimuth.
  if (view.sunScreen && view.sunScreen.elevation > -0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sx = view.sunScreen.x;
    for (let i = 0; i < 90; i++) {
      const t = (i / 90 + (time * 0.05) % (1 / 90));
      const y = horizon + Math.pow(t, 1.7) * (h - horizon);
      const spread = 14 + t * w * 0.16;
      const jitter = Math.sin(i * 47.3 + time * 2.6) * spread * 0.7;
      const len = 6 + t * 54 * (0.5 + 0.5 * Math.sin(i * 13.7));
      ctx.strokeStyle = `rgba(255,226,160,${0.05 + t * 0.30})`;
      ctx.lineWidth = 1 + t * 2.4;
      ctx.beginPath();
      ctx.moveTo(sx + jitter - len / 2, y);
      ctx.lineTo(sx + jitter + len / 2, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Wave streaks rushing past, denser and longer near the bottom.
  ctx.save();
  ctx.lineCap = 'round';
  const speedFlow = (time * (0.25 + plane.speed / 160)) % 1;
  for (let row = 0; row < 26; row++) {
    const t = ((row + speedFlow) / 26);
    const y = horizon + Math.pow(t, 1.85) * (h - horizon) * 1.02;
    const alpha = 0.04 + t * 0.20;
    ctx.strokeStyle = palette.rain ? `rgba(220,235,245,${alpha + 0.08})` : `rgba(210,240,250,${alpha})`;
    ctx.lineWidth = 1 + t * 2.6;
    const count = 7;
    for (let i = 0; i < count; i++) {
      const seed = row * 31.7 + i * 57.3;
      const x = ((seed * 13.1 - plane.x * 0.02 - Math.sin(plane.heading) * time * plane.speed * 0.4) % (w * 1.3) + w * 1.3) % (w * 1.3) - w * 0.15;
      const len = (10 + t * 90) * (0.6 + 0.4 * Math.sin(seed));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y + t * 3); ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawWorld(ctx, view, game) {
  const items = [];
  for (const island of ISLANDS) {
    const p = project(view, island.x, island.y, 0);
    if (p && p.forward < 9000) items.push({ depth: p.forward, draw: () => drawIsland(ctx, view, island, p) });
  }
  for (const boat of SCENERY.boats) {
    const p = project(view, boat.x, boat.y, 0);
    if (p && p.forward < 5200) items.push({ depth: p.forward, draw: () => drawBoat(ctx, view, boat, p, false) });
  }
  for (const buoy of SCENERY.buoys) {
    const p = project(view, buoy.x, buoy.y, 0);
    if (p && p.forward < 2600) items.push({ depth: p.forward, draw: () => drawBuoy(ctx, view, buoy, p) });
  }
  for (const rock of SCENERY.rocks) {
    const p = project(view, rock.x, rock.y, 0);
    if (p && p.forward < 3200) items.push({ depth: p.forward, draw: () => drawRock(ctx, view, rock, p) });
  }
  // The strip and water lane are drawn after the islands (below): island
  // ellipses are billboards and would otherwise swallow the runway.

  // Objectives and their markers.
  game.objectives.forEach((obj, index) => {
    const p = project(view, obj.x, obj.y, obj.alt);
    if (!p) return;
    items.push({
      depth: p.forward - 60,
      draw: () => drawObjective(ctx, view, game, obj, index, p),
    });
  });
  for (const pod of game.pods) {
    const p = project(view, pod.x, pod.y, pod.alt);
    if (p) items.push({ depth: p.forward - 20, draw: () => drawPod(ctx, view, pod, p) });
  }
  for (const cloud of SCENERY.clouds) {
    const cx = cloud.x + Math.sin(view.time * 0.01 + cloud.seed) * 60;
    const p = project(view, cx, cloud.y, cloud.alt);
    if (p && p.forward < 8200) items.push({ depth: p.forward + 400, draw: () => drawCloud(ctx, view, cloud, p) });
  }

  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();

  const laneP = project(view, WATER_LANE.x, WATER_LANE.y, 0);
  if (laneP && laneP.forward < 5200) drawStrip(ctx, view, WATER_LANE, true);
  const stripP = project(view, RUNWAY.x, RUNWAY.y, RUNWAY.elevation);
  if (stripP && stripP.forward < 6200) drawStrip(ctx, view, RUNWAY, false);

  drawTreesAndHouses(ctx, view);
  drawLighthouseBeams(ctx, view);
  if (view.palette.rain) drawRain(ctx, view);
  drawBirds(ctx, view);
}

function drawIsland(ctx, view, island, p) {
  const { palette } = view;
  const rx = island.rx * p.scale, ry = island.ry * p.scale * 0.34;
  if (rx < 3) return;
  const relRot = island.rot - view.plane.heading;
  const fogA = Math.min(0.72, Math.max(0, (p.forward - 2600) / 6400));
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.sin(relRot) * 0.35);

  // Foam edge, sand, then land.
  ctx.fillStyle = 'rgba(235,250,250,0.55)';
  ellipse(ctx, 0, ry * 0.04, rx * 1.02, ry * 1.06);
  ctx.fillStyle = palette.sand;
  ellipse(ctx, 0, 0, rx, ry);
  const landGrad = ctx.createLinearGradient(0, -ry, 0, ry);
  landGrad.addColorStop(0, shade(palette.land, 22));
  landGrad.addColorStop(1, palette.landDark);
  ctx.fillStyle = island.kind === 'reef' ? shade(palette.sand, -14) : landGrad;
  ellipse(ctx, 0, -ry * 0.05, rx * 0.965, ry * 0.94);

  if (island.kind === 'lagoon') {
    ctx.fillStyle = palette.seaFar;
    ellipse(ctx, rx * 0.08, -ry * 0.12, rx * 0.46, ry * 0.42);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ellipse(ctx, rx * 0.08, -ry * 0.20, rx * 0.40, ry * 0.30);
  }

  // Summit: a shaded cone rising from the island's heart.
  const peakH = island.peak * p.scale * 0.92;
  if (peakH > 7 && island.kind !== 'reef') {
    const baseY = -ry * 0.18;
    const halfBase = rx * 0.58;
    ctx.fillStyle = shade(palette.landDark, 6);
    triangle(ctx, -halfBase, baseY, 0, baseY - peakH, 0, baseY);
    ctx.fillStyle = shade(palette.land, -18);
    triangle(ctx, 0, baseY - peakH, halfBase, baseY, 0, baseY);
    // Rocky cap, snow or ember depending on the island.
    const capY = baseY - peakH;
    const capW = halfBase * 0.30, capH = peakH * 0.30;
    ctx.fillStyle = island.kind === 'volcano' ? '#3a3230' : palette.rock;
    triangle(ctx, -capW, capY + capH, 0, capY, capW, capY + capH);
    if (island.peak > 300 && island.kind !== 'volcano') {
      ctx.fillStyle = 'rgba(245,250,255,0.92)';
      triangle(ctx, -capW * 0.62, capY + capH * 0.62, 0, capY, capW * 0.62, capY + capH * 0.62);
    }
    if (island.kind === 'volcano') {
      const pulse = 0.65 + 0.35 * Math.sin(view.time * 2.1);
      ctx.fillStyle = `rgba(255,${110 + Math.round(60 * pulse)},40,${0.75 * pulse})`;
      ellipse(ctx, 0, capY + capH * 0.16, capW * 0.42, capH * 0.16);
      // Smoke plume drifting off the crater.
      ctx.fillStyle = 'rgba(200,200,205,0.35)';
      for (let i = 0; i < 5; i++) {
        const t = ((view.time * 0.08 + i / 5) % 1);
        ellipse(ctx, t * rx * 0.5, capY - t * peakH * 0.55, capW * (0.4 + t * 1.3), capH * (0.18 + t * 0.4));
      }
    }
  }
  if (fogA > 0.02) {
    ctx.fillStyle = view.palette.fog + fogA.toFixed(3) + ')';
    ellipse(ctx, 0, -ry * 0.3, rx * 1.06, ry * 1.5 + peakH * 0.4);
  }
  ctx.restore();
}

function drawTreesAndHouses(ctx, view) {
  const items = [];
  for (const tree of SCENERY.trees) {
    const p = project(view, tree.x, tree.y, tree.h);
    if (p && p.forward > 60 && p.forward < 3000) items.push({ depth: p.forward, tree, p });
  }
  items.sort((a, b) => b.depth - a.depth);
  ctx.save();
  for (const { tree, p } of items) {
    if (p.forward < 150) continue;
    const s = Math.min(24, Math.max(1.2, 15 * tree.s * p.scale));
    if (s < 1.4) continue;
    ctx.fillStyle = tree.tone > 0.5 ? shade(view.palette.landDark, -12) : view.palette.landDark;
    triangle(ctx, p.x - s * 0.42, p.y, p.x, p.y - s * 1.7, p.x + s * 0.42, p.y);
    ctx.fillStyle = shade(view.palette.land, -6);
    triangle(ctx, p.x - s * 0.3, p.y - s * 0.55, p.x, p.y - s * 1.95, p.x + s * 0.3, p.y - s * 0.55);
  }
  const night = view.palette.stars > 0.2;
  for (const house of SCENERY.houses) {
    const p = project(view, house.x, house.y, house.h);
    if (!p || p.forward < 170 || p.forward > 3400) continue;
    const s = Math.min(21, Math.max(1.6, 17 * p.scale));
    if (s < 2) continue;
    ctx.fillStyle = house.tone > 0.5 ? '#e8dcc4' : '#d8c8a8';
    ctx.fillRect(p.x - s * 0.55, p.y - s * 0.62, s * 1.1, s * 0.62);
    ctx.fillStyle = house.tone > 0.5 ? '#a84a38' : '#7a4a3a';
    triangle(ctx, p.x - s * 0.68, p.y - s * 0.62, p.x, p.y - s * 1.12, p.x + s * 0.68, p.y - s * 0.62);
    if (night && house.lit) {
      ctx.fillStyle = 'rgba(255,205,110,0.95)';
      ctx.fillRect(p.x - s * 0.16, p.y - s * 0.44, s * 0.3, s * 0.3);
    }
  }
  ctx.restore();
}

function drawStrip(ctx, view, strip, water) {
  const ends = runwayEnds(strip);
  const perp = { x: ends.dy, y: -ends.dx };
  const hw = strip.width / 2;
  const corners = [
    [ends.a.x + perp.x * hw, ends.a.y + perp.y * hw],
    [ends.b.x + perp.x * hw, ends.b.y + perp.y * hw],
    [ends.b.x - perp.x * hw, ends.b.y - perp.y * hw],
    [ends.a.x - perp.x * hw, ends.a.y - perp.y * hw],
  ].map(([x, y]) => project(view, x, y, strip.elevation));
  if (corners.some((c) => !c)) return;
  ctx.save();
  ctx.beginPath();
  corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
  ctx.closePath();
  ctx.fillStyle = water ? 'rgba(120,220,235,0.20)' : '#4c4f52';
  ctx.fill();
  ctx.strokeStyle = water ? 'rgba(190,245,250,0.8)' : 'rgba(245,245,240,0.85)';
  ctx.lineWidth = Math.max(1, 3.2 * (corners[0].scale + corners[1].scale) / 2);
  ctx.stroke();

  // Centreline dashes and threshold bars.
  ctx.strokeStyle = water ? 'rgba(255,255,190,0.9)' : '#f5f2e2';
  for (let i = 0; i < 9; i++) {
    const t0 = 0.06 + i * 0.105, t1 = t0 + 0.055;
    const p0 = project(view, ends.a.x + (ends.b.x - ends.a.x) * t0, ends.a.y + (ends.b.y - ends.a.y) * t0, strip.elevation + 1);
    const p1 = project(view, ends.a.x + (ends.b.x - ends.a.x) * t1, ends.a.y + (ends.b.y - ends.a.y) * t1, strip.elevation + 1);
    if (!p0 || !p1) continue;
    ctx.lineWidth = Math.max(1, 4.5 * p0.scale);
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
  // Edge lights, lit bright at night and dusk.
  const lit = view.palette.stars > 0.15 || view.palette.rain > 0;
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    for (const side of [-1, 1]) {
      const x = ends.a.x + (ends.b.x - ends.a.x) * t + perp.x * hw * side;
      const y = ends.a.y + (ends.b.y - ends.a.y) * t + perp.y * hw * side;
      const p = project(view, x, y, strip.elevation + 3);
      if (!p) continue;
      const r = Math.max(1.1, 2.6 * p.scale);
      ctx.fillStyle = lit ? '#ffe9a8' : '#cfd8dc';
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      if (lit) {
        ctx.fillStyle = 'rgba(255,220,130,0.30)';
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.1, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawObjective(ctx, view, game, obj, index, p) {
  const active = index === game.objectiveIndex && !obj.done;
  const done = obj.done;
  const pulse = 0.5 + 0.5 * Math.sin(view.time * 3.2);
  ctx.save();
  if (obj.kind === 'ring') {
    const r = Math.max(9, WORLD.ringRadius * p.scale);
    const squash = 0.92;
    // Beacon beam so the hoop reads from far off.
    if (active) {
      const beam = ctx.createLinearGradient(p.x, p.y - r * 3.4, p.x, p.y + r * 1.4);
      beam.addColorStop(0, 'rgba(255,214,110,0)');
      beam.addColorStop(0.7, `rgba(255,214,110,${0.16 + pulse * 0.12})`);
      beam.addColorStop(1, 'rgba(255,214,110,0)');
      ctx.fillStyle = beam;
      ctx.fillRect(p.x - r * 0.16, p.y - r * 3.4, r * 0.32, r * 4.8);
    }
    ctx.lineWidth = Math.max(2.2, r * 0.085);
    ctx.strokeStyle = done ? 'rgba(140,230,170,0.55)' : active ? '#ffd66e' : 'rgba(255,214,110,0.5)';
    ctx.shadowColor = active ? 'rgba(255,190,70,0.9)' : 'transparent';
    ctx.shadowBlur = active ? 18 + pulse * 12 : 0;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * squash, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1.2, r * 0.03);
    ctx.strokeStyle = done ? 'rgba(200,255,220,0.6)' : 'rgba(255,246,214,0.95)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.90, r * squash * 0.90, 0, 0, Math.PI * 2); ctx.stroke();
    // Hoop lamps around the rim.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + view.time * 0.4;
      const lx = p.x + Math.cos(a) * r, ly = p.y + Math.sin(a) * r * squash;
      ctx.fillStyle = done ? '#b9f4cd' : '#fff2c0';
      ctx.beginPath(); ctx.arc(lx, ly, Math.max(1.4, r * 0.035), 0, Math.PI * 2); ctx.fill();
    }
    if (active && r > 26) {
      ctx.fillStyle = 'rgba(255,246,214,0.92)';
      ctx.font = `700 ${Math.max(11, r * 0.20)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('RING', p.x, p.y - r * squash - 10);
    }
  } else if (obj.kind === 'drop') {
    const groundP = project(view, obj.x, obj.y, 2) || p;
    const r = Math.max(10, WORLD.dropRadius * groundP.scale);
    ctx.strokeStyle = done ? 'rgba(140,230,170,0.7)' : active ? '#7ef0c1' : 'rgba(126,240,193,0.45)';
    ctx.lineWidth = Math.max(2, r * 0.05);
    ctx.setLineDash([r * 0.22, r * 0.14]);
    ctx.beginPath(); ctx.ellipse(groundP.x, groundP.y, r, r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.ellipse(groundP.x, groundP.y, r * 0.42, r * 0.15, 0, 0, Math.PI * 2); ctx.stroke();
    if (active) drawMarkerBeam(ctx, groundP, '#7ef0c1', pulse);
  } else if (obj.kind === 'rescue') {
    const groundP = project(view, obj.x, obj.y, 0) || p;
    drawBoat(ctx, view, { x: obj.x, y: obj.y, heading: 0.8, phase: 1.3, tone: 0.2, sail: false }, groundP, true);
    const r = Math.max(12, WORLD.rescueRadius * groundP.scale);
    ctx.strokeStyle = done ? 'rgba(140,230,170,0.7)' : active ? '#8ef58e' : 'rgba(142,245,142,0.45)';
    ctx.lineWidth = Math.max(2, r * 0.035);
    ctx.setLineDash([r * 0.16, r * 0.10]);
    ctx.beginPath(); ctx.ellipse(groundP.x, groundP.y, r, r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    if (active) {
      drawMarkerBeam(ctx, groundP, '#8ef58e', pulse);
      // Flare arcs over the boat.
      for (let i = 0; i < 3; i++) {
        const t = ((view.time * 0.45 + i / 3) % 1);
        const fx = groundP.x + (t - 0.5) * r * 1.5;
        const fy = groundP.y - Math.sin(t * Math.PI) * r * 0.85 - 8;
        ctx.fillStyle = `rgba(255,${120 + Math.round(90 * (1 - t))},60,${1 - t})`;
        ctx.beginPath(); ctx.arc(fx, fy, Math.max(2, r * 0.045), 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (obj.kind === 'land' && active) {
    const groundP = project(view, obj.x, obj.y, 4) || p;
    drawMarkerBeam(ctx, groundP, '#ffd66e', pulse);
  }
  ctx.restore();
}

function drawMarkerBeam(ctx, p, color, pulse) {
  const height = Math.max(70, 260 * p.scale);
  const grad = ctx.createLinearGradient(p.x, p.y - height, p.x, p.y);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(1, color);
  ctx.save();
  ctx.globalAlpha = 0.30 + pulse * 0.22;
  ctx.fillStyle = grad;
  const half = Math.max(2.5, 9 * p.scale);
  ctx.beginPath();
  ctx.moveTo(p.x - half * 0.35, p.y - height);
  ctx.lineTo(p.x + half * 0.35, p.y - height);
  ctx.lineTo(p.x + half, p.y);
  ctx.lineTo(p.x - half, p.y);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawBoat(ctx, view, boat, p, distress) {
  const s = Math.max(2.5, 30 * p.scale);
  if (s < 3) return;
  const bob = Math.sin(view.time * 1.6 + boat.phase) * s * 0.06;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  // Wake and foam.
  ctx.strokeStyle = 'rgba(235,250,250,0.5)';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath(); ctx.ellipse(0, s * 0.18, s * 1.15, s * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
  // Hull.
  ctx.fillStyle = distress ? '#b8433a' : (boat.tone > 0.5 ? '#31597a' : '#7a4a32');
  ctx.beginPath();
  ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.lineTo(s * 0.72, s * 0.34); ctx.lineTo(-s * 0.66, s * 0.34);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8e2d2';
  ctx.fillRect(-s * 0.42, -s * 0.34, s * 0.84, s * 0.34);
  ctx.fillStyle = '#274b6b';
  ctx.fillRect(-s * 0.30, -s * 0.27, s * 0.22, s * 0.16);
  ctx.fillRect(s * 0.06, -s * 0.27, s * 0.22, s * 0.16);
  if (boat.sail && !distress) {
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = Math.max(1, s * 0.045);
    ctx.beginPath(); ctx.moveTo(0, -s * 0.3); ctx.lineTo(0, -s * 1.75); ctx.stroke();
    ctx.fillStyle = 'rgba(250,246,232,0.95)';
    triangle(ctx, s * 0.06, -s * 1.7, s * 0.06, -s * 0.36, s * 0.78, -s * 0.36);
    ctx.fillStyle = 'rgba(240,225,195,0.9)';
    triangle(ctx, -s * 0.06, -s * 1.55, -s * 0.06, -s * 0.36, -s * 0.55, -s * 0.36);
  }
  if (distress) {
    // Crew waving on deck.
    ctx.strokeStyle = '#ffd9a8'; ctx.lineWidth = Math.max(1.2, s * 0.06);
    for (const dx of [-0.25, 0.05, 0.32]) {
      const wave = Math.sin(view.time * 6 + dx * 9) * s * 0.12;
      ctx.beginPath();
      ctx.moveTo(s * dx, -s * 0.34); ctx.lineTo(s * dx, -s * 0.72);
      ctx.lineTo(s * dx + wave, -s * 0.98);
      ctx.stroke();
      ctx.fillStyle = '#ffd9a8';
      ctx.beginPath(); ctx.arc(s * dx, -s * 0.82, s * 0.09, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawBuoy(ctx, view, buoy, p) {
  const s = Math.max(1.6, 9 * p.scale);
  const bob = Math.sin(view.time * 2 + buoy.phase) * s * 0.25;
  ctx.save();
  ctx.fillStyle = '#d84a3a';
  triangle(ctx, p.x - s * 0.6, p.y + bob, p.x, p.y - s * 1.3 + bob, p.x + s * 0.6, p.y + bob);
  const blink = Math.sin(view.time * 2.4 + buoy.phase) > 0.55;
  if (blink) {
    ctx.fillStyle = 'rgba(255,230,150,0.95)';
    ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.45 + bob, s * 0.32, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawRock(ctx, view, rock, p) {
  const s = Math.max(2, rock.s * p.scale);
  ctx.save();
  ctx.fillStyle = 'rgba(235,250,250,0.45)';
  ellipse(ctx, p.x, p.y + s * 0.12, s * 1.25, s * 0.30);
  ctx.fillStyle = rock.tone > 0.5 ? '#5c534c' : '#6e6258';
  triangle(ctx, p.x - s, p.y + s * 0.14, p.x - s * 0.15, p.y - s * 0.85, p.x + s * 0.35, p.y + s * 0.14);
  ctx.fillStyle = '#7d7062';
  triangle(ctx, p.x - s * 0.15, p.y - s * 0.85, p.x + s, p.y + s * 0.14, p.x + s * 0.35, p.y + s * 0.14);
  ctx.restore();
}

function drawCloud(ctx, view, cloud, p) {
  const s = Math.min(300, cloud.s * p.scale * 0.62);
  if (s < 8) return;
  const near = p.forward < 900 && Math.abs(cloud.alt - view.plane.alt) < 190;
  ctx.save();
  ctx.globalAlpha = near ? 0.42 : 0.78;
  ctx.fillStyle = view.palette.cloudShade;
  cloudPuffs(ctx, p.x, p.y + s * 0.10, s, cloud.seed);
  ctx.fillStyle = view.palette.cloud;
  cloudPuffs(ctx, p.x, p.y, s, cloud.seed);
  ctx.restore();
}

function cloudPuffs(ctx, x, y, s, seed) {
  for (let i = 0; i < 6; i++) {
    const a = seed + i * 2.39;
    const dx = Math.cos(a) * s * 0.55;
    const dy = Math.sin(a * 1.7) * s * 0.10;
    const r = s * (0.30 + 0.16 * Math.abs(Math.sin(a * 3.1)));
    ctx.beginPath();
    ctx.ellipse(x + dx, y + dy, r * 1.5, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPod(ctx, view, pod, p) {
  const s = Math.max(3, 13 * p.scale);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.sin(pod.spin) * 0.35);
  // Parachute canopy and crate.
  if (!pod.landed) {
    ctx.strokeStyle = 'rgba(240,240,230,0.85)';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(-s * 0.9, -s * 1.15); ctx.lineTo(0, -s * 0.25);
    ctx.moveTo(s * 0.9, -s * 1.15); ctx.lineTo(0, -s * 0.25);
    ctx.stroke();
    ctx.fillStyle = '#e2703a';
    ctx.beginPath(); ctx.arc(0, -s * 1.05, s * 0.95, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f6f0e2';
    ctx.beginPath(); ctx.arc(0, -s * 1.05, s * 0.5, Math.PI, 0); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(-s * 0.42, -s * 0.25, s * 0.84, s * 0.7);
  ctx.strokeStyle = '#5e472a'; ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.strokeRect(-s * 0.42, -s * 0.25, s * 0.84, s * 0.7);
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, -s * 0.25); ctx.lineTo(s * 0.42, s * 0.45);
  ctx.moveTo(s * 0.42, -s * 0.25); ctx.lineTo(-s * 0.42, s * 0.45);
  ctx.stroke();
  ctx.restore();
}

function drawLighthouseBeams(ctx, view) {
  const dark = view.palette.stars > 0.12 || view.palette.rain > 0;
  for (const light of LIGHTHOUSES) {
    const p = project(view, light.x, light.y, light.h);
    if (!p || p.forward > 6500) continue;
    const s = Math.max(2.5, 34 * p.scale);
    ctx.save();
    // Tower with red bands.
    ctx.fillStyle = '#f2ede0';
    ctx.beginPath();
    ctx.moveTo(p.x - s * 0.30, p.y + s * 1.5);
    ctx.lineTo(p.x - s * 0.19, p.y);
    ctx.lineTo(p.x + s * 0.19, p.y);
    ctx.lineTo(p.x + s * 0.30, p.y + s * 1.5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8433a';
    ctx.fillRect(p.x - s * 0.255, p.y + s * 0.42, s * 0.51, s * 0.34);
    ctx.fillRect(p.x - s * 0.285, p.y + s * 1.02, s * 0.57, s * 0.34);
    ctx.fillStyle = '#2c3540';
    ctx.fillRect(p.x - s * 0.24, p.y - s * 0.30, s * 0.48, s * 0.30);
    triangle(ctx, p.x - s * 0.34, p.y - s * 0.30, p.x, p.y - s * 0.62, p.x + s * 0.34, p.y - s * 0.30);
    const lampOn = dark || Math.sin(view.time * 1.3 + light.x) > 0.2;
    if (lampOn) {
      ctx.fillStyle = '#ffeeb0';
      ctx.beginPath(); ctx.arc(p.x, p.y - s * 0.15, s * 0.15, 0, Math.PI * 2); ctx.fill();
      if (dark) {
        const sweep = Math.sin(view.time * 0.55 + light.x * 0.01);
        const grad = ctx.createLinearGradient(p.x, p.y, p.x + sweep * s * 9, p.y - s * 0.4);
        grad.addColorStop(0, 'rgba(255,238,176,0.34)');
        grad.addColorStop(1, 'rgba(255,238,176,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s * 0.15);
        ctx.lineTo(p.x + sweep * s * 9, p.y - s * 1.15);
        ctx.lineTo(p.x + sweep * s * 9, p.y + s * 0.55);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawRain(ctx, view) {
  const { w, h, plane, time } = view;
  ctx.save();
  ctx.strokeStyle = 'rgba(205,225,240,0.42)';
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  const slant = -plane.bank * 26 - 9;
  ctx.beginPath();
  for (let i = 0; i < 150; i++) {
    const seed = i * 73.7;
    const x = ((seed * 17.3 + time * 260) % (w + 120)) - 60;
    const y = ((seed * 29.1 + time * 980) % (h + 80)) - 40;
    const len = 13 + (i % 5) * 4;
    ctx.moveTo(x, y);
    ctx.lineTo(x + slant * (len / 22), y + len);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBirds(ctx, view) {
  ctx.save();
  ctx.strokeStyle = 'rgba(30,42,56,0.75)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let flock = 0; flock < 2; flock++) {
    const baseX = view.w * (0.22 + flock * 0.5) + Math.sin(view.time * 0.13 + flock * 2.4) * view.w * 0.09;
    const baseY = view.horizon * (0.42 + flock * 0.16) + Math.sin(view.time * 0.7 + flock) * 9;
    for (let i = 0; i < 6; i++) {
      const x = baseX + (i - 2.5) * 26 + Math.abs(i - 2.5) * 7;
      const y = baseY + Math.abs(i - 2.5) * 8;
      const flap = Math.sin(view.time * 7 + i * 0.9 + flock) * 5;
      ctx.beginPath();
      ctx.moveTo(x - 9, y + flap);
      ctx.quadraticCurveTo(x - 3, y - 3, x, y);
      ctx.quadraticCurveTo(x + 3, y - 3, x + 9, y + flap);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  ctx.fill();
}

function triangle(ctx, x1, y1, x2, y2, x3, y3) {
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3);
  ctx.closePath(); ctx.fill();
}

// Lighten or darken a #rrggbb colour by an amount.
export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount));
  return `rgb(${r},${g},${b})`;
}
