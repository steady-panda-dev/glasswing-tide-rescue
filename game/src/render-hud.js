// Instruments and screens: compass tape, lit gauges, minimap, objective
// banner, warnings, touch controls, and the title / briefing / results panels.

import { HELP_LINES, MISSIONS, PLANE } from './config.js';
import { ISLANDS, RUNWAY } from './world.js';
import { navTo } from './flight-model.js';
import { project } from './render-world.js';

const INK = '#f4f8fa';
const DIM = 'rgba(220,235,245,0.72)';
const AMBER = '#ffd66e';
const MINT = '#7ef0c1';
const RED = '#ff6a5e';
const PANEL = 'rgba(10,24,38,0.72)';
const PANEL_EDGE = 'rgba(150,205,230,0.45)';

export function drawHud(ctx, view, game) {
  drawCompassTape(ctx, view, game);
  drawObjectiveBanner(ctx, view, game);
  drawMinimap(ctx, view, game);
  drawTargetMarker(ctx, view, game);
  drawInstrumentPanel(ctx, view, game);
  drawWarnings(ctx, view, game);
  if (game.inputUsingTouch && game.screen === 'play') drawTouchControls(ctx, view, game);
}

function panel(ctx, x, y, w, h, r = 12) {
  ctx.save();
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 600) {
  ctx.save();
  ctx.font = `${weight} ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,10,20,0.65)';
  ctx.shadowBlur = 4;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function headingDeg(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}

function drawCompassTape(ctx, view, game) {
  const { w, plane } = view;
  const tapeW = Math.min(430, w * 0.42), tapeH = 34;
  const x = (w - tapeW) / 2, y = 12;
  panel(ctx, x, y, tapeW, tapeH, 9);
  const deg = headingDeg(plane);
  ctx.save();
  ctx.beginPath(); roundRect(ctx, x + 3, y + 3, tapeW - 6, tapeH - 6, 7); ctx.clip();
  const pxPerDeg = tapeW / 110;
  for (let d = -70; d <= 70; d += 5) {
    const heading = ((Math.round(deg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = w / 2 + (heading - deg + (heading - deg > 180 ? -360 : heading - deg < -180 ? 360 : 0)) * pxPerDeg;
    if (tx < x + 8 || tx > x + tapeW - 8) continue;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + tapeH - 6);
    ctx.lineTo(tx, y + tapeH - (major ? 15 : 10));
    ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[heading] || String(heading / 10).padStart(2, '0');
      text(ctx, label, tx, y + 11, 12.5, heading % 90 === 0 ? AMBER : INK, 'center', 700);
    }
  }
  ctx.restore();
  // Lubber line and digital heading.
  ctx.save();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 6, y + 1); ctx.lineTo(w / 2 + 6, y + 1); ctx.lineTo(w / 2, y + 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, `${String(Math.round(deg)).padStart(3, '0')}°`, w / 2, y + tapeH + 13, 14, AMBER, 'center', 800);
  void game;
}

function drawObjectiveBanner(ctx, view, game) {
  const { w } = view;
  const bw = Math.min(460, w * 0.40);
  panel(ctx, 14, 12, bw, 76, 12);
  const obj = game.objectives[game.objectiveIndex];
  text(ctx, game.mission.name.toUpperCase(), 28, 30, 12, MINT, 'left', 800);
  if (obj) {
    text(ctx, `${game.objectiveIndex + 1}/${game.objectives.length}  ${obj.label}`, 28, 53, 16.5, INK, 'left', 700);
    const nav = navTo(game.plane, obj.x, obj.y, obj.alt);
    const dist = nav.distance >= 1000 ? `${(nav.distance / 1000).toFixed(2)} km` : `${Math.round(nav.distance)} m`;
    text(ctx, `${dist} · ${obj.kind.toUpperCase()}`, 28, 74, 13, DIM, 'left', 600);
  } else {
    text(ctx, 'All objectives complete', 28, 53, 16.5, MINT, 'left', 700);
  }
  // Score, combo and clock on the right of the banner.
  text(ctx, String(game.score).padStart(6, '0'), 14 + bw - 16, 34, 21, AMBER, 'right', 800);
  if (game.combo > 1) {
    text(ctx, `COMBO ×${game.combo}`, 14 + bw - 16, 56, 13, MINT, 'right', 800);
  }
  const t = Math.max(0, game.timeLeft);
  const clock = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  text(ctx, clock, 14 + bw - 16, 74, 13.5, t < 30 ? RED : DIM, 'right', 700);

  // Transient centre message (ring threaded, pod away, survivor aboard...).
  if (game.message && view.time < game.message.until) {
    const remain = game.message.until - view.time;
    const alpha = Math.min(1, remain / 0.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    const my = view.h * 0.24;
    text(ctx, game.message.text, w / 2, my, 34, AMBER, 'center', 800);
    if (game.message.sub) text(ctx, game.message.sub, w / 2, my + 34, 16, INK, 'center', 600);
    ctx.restore();
  }
}

function drawMinimap(ctx, view, game) {
  const size = Math.min(196, view.w * 0.20);
  const x = view.w - size - 14, y = 12;
  panel(ctx, x, y, size, size, 14);
  const cx = x + size / 2, cy = y + size / 2;
  const scale = (size / 2 - 12) / 3400;
  ctx.save();
  ctx.beginPath(); roundRect(ctx, x + 3, y + 3, size - 6, size - 6, 11); ctx.clip();
  ctx.fillStyle = 'rgba(18,64,92,0.85)';
  ctx.fillRect(x, y, size, size);
  // Islands.
  for (const island of ISLANDS) {
    ctx.fillStyle = island.kind === 'volcano' ? '#7a5a48' : '#4d8a58';
    ctx.beginPath();
    ctx.ellipse(cx + island.x * scale, cy - island.y * scale,
      Math.max(2.5, island.rx * scale), Math.max(2, island.ry * scale),
      -island.rot, 0, Math.PI * 2);
    ctx.fill();
  }
  // Home strip.
  ctx.strokeStyle = '#f5f2e2';
  ctx.lineWidth = 2.4;
  const rdx = Math.sin(RUNWAY.heading) * RUNWAY.length / 2 * scale;
  const rdy = Math.cos(RUNWAY.heading) * RUNWAY.length / 2 * scale;
  ctx.beginPath();
  ctx.moveTo(cx + RUNWAY.x * scale - rdx, cy - RUNWAY.y * scale + rdy);
  ctx.lineTo(cx + RUNWAY.x * scale + rdx, cy - RUNWAY.y * scale - rdy);
  ctx.stroke();
  // Objectives.
  game.objectives.forEach((obj, i) => {
    const ox = cx + obj.x * scale, oy = cy - obj.y * scale;
    const active = i === game.objectiveIndex && !obj.done;
    ctx.fillStyle = obj.done ? '#8ee6ae' : active ? AMBER : 'rgba(255,214,110,0.55)';
    ctx.beginPath(); ctx.arc(ox, oy, active ? 5.5 : 3.6, 0, Math.PI * 2); ctx.fill();
    if (active) {
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ox, oy, 8 + Math.sin(view.time * 4) * 2.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  // The plane, with a heading wedge.
  const px = cx + game.plane.x * scale, py = cy - game.plane.y * scale;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(game.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N', cx, y + 11, 11, AMBER, 'center', 800);
}

function drawTargetMarker(ctx, view, game) {
  const obj = game.objectives[game.objectiveIndex];
  if (!obj || game.screen !== 'play') return;
  const p = project(view, obj.x, obj.y, obj.kind === 'ring' ? obj.alt : Math.max(obj.alt, 30));
  const nav = navTo(game.plane, obj.x, obj.y, obj.alt);
  const onScreen = p && p.x > 50 && p.x < view.w - 50 && p.y > 70 && p.y < view.h - 150;
  ctx.save();
  if (onScreen && nav.distance > 190) {
    // Diamond marker over the objective itself.
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2.4;
    const s = 11 + Math.sin(view.time * 4) * 2;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.rotate(-Math.PI / 4);
    text(ctx, nav.distance >= 1000 ? `${(nav.distance / 1000).toFixed(1)} km` : `${Math.round(nav.distance)} m`,
      0, 24, 13, AMBER, 'center', 700);
  } else if (!onScreen) {
    // Edge arrow pointing the way to turn.
    const cx = view.w / 2, cy = view.h * 0.46;
    const ang = nav.relative;
    const ex = cx + Math.sin(ang) * view.w * 0.36;
    const ey = cy - Math.cos(ang) * view.h * 0.30;
    ctx.translate(ex, ey);
    ctx.rotate(ang);
    ctx.fillStyle = AMBER;
    ctx.shadowColor = 'rgba(255,190,70,0.8)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(11, 10); ctx.lineTo(0, 4); ctx.lineTo(-11, 10);
    ctx.closePath(); ctx.fill();
    ctx.rotate(-ang);
    text(ctx, nav.distance >= 1000 ? `${(nav.distance / 1000).toFixed(1)} km` : `${Math.round(nav.distance)} m`,
      0, 28, 13.5, AMBER, 'center', 800);
  }
  ctx.restore();
}

function drawInstrumentPanel(ctx, view, game) {
  const { w, h, plane } = view;
  const panelW = Math.min(760, w * 0.78);
  const panelH = 118;
  const x = (w - panelW) / 2, y = h - panelH - 10;
  // Lit cockpit coaming.
  ctx.save();
  const grad = ctx.createLinearGradient(0, y, 0, y + panelH);
  grad.addColorStop(0, 'rgba(16,34,50,0.88)');
  grad.addColorStop(1, 'rgba(6,16,28,0.94)');
  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(255,214,110,0.5)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, panelW, panelH, 18);
  ctx.fill(); ctx.stroke();
  ctx.restore();

  const gaugeY = y + panelH / 2 - 6;
  const slot = panelW / 6;
  drawDial(ctx, x + slot * 0.5, gaugeY, 40, {
    label: 'KNOTS', value: plane.speed * 1.944, min: 0, max: 260,
    digital: `${Math.round(plane.speed * 1.944)}`,
    dangerFrom: PLANE.stallSpeed * 1.944,
  });
  drawAttitude(ctx, x + slot * 1.5, gaugeY, 40, plane);
  drawDial(ctx, x + slot * 2.5, gaugeY, 40, {
    label: 'ALT FT', value: plane.alt * 3.281, min: 0, max: 3200,
    digital: `${Math.round(plane.alt * 3.281)}`,
  });
  drawDial(ctx, x + slot * 3.5, gaugeY, 40, {
    label: 'V/S', value: plane.vspeed * 196.85, min: -2000, max: 2000,
    digital: `${plane.vspeed >= 0 ? '+' : ''}${Math.round(plane.vspeed * 196.85)}`,
    bipolar: true,
  });
  // Throttle, fuel and hull bars.
  const barX = x + slot * 4.14, barW = slot * 1.08;
  drawBar(ctx, barX, y + 26, barW, 'THR', plane.throttle, AMBER);
  drawBar(ctx, barX, y + 52, barW, 'FUEL', plane.fuel / 100,
    plane.fuel < 18 ? RED : MINT);
  drawBar(ctx, barX, y + 78, barW, 'HULL', plane.hull / 100,
    plane.hull < 35 ? RED : '#8ecdf0');
  // Pods and survivors readouts.
  const infoX = x + slot * 5.62;
  text(ctx, `PODS ${game.podsLeft}`, infoX, y + 30, 14, game.podsLeft > 0 ? INK : DIM, 'center', 800);
  text(ctx, `SOULS ${game.survivors}`, infoX, y + 56, 14, game.survivors > 0 ? MINT : DIM, 'center', 800);
  text(ctx, `HDG ${String(Math.round(headingDeg(plane))).padStart(3, '0')}°`, infoX, y + 82, 13, DIM, 'center', 700);

  // Winch progress ring, centre screen, while the lift is on.
  if (game.winch.active) {
    const cx = w / 2, cy = h * 0.40;
    ctx.save();
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#8ef58e';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + game.winch.progress * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    text(ctx, 'WINCHING', cx, cy, 13, '#8ef58e', 'center', 800);
    text(ctx, 'hold her steady', cx, cy + 52, 13, INK, 'center', 600);
  }
}

function drawDial(ctx, cx, cy, r, opts) {
  ctx.save();
  const face = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
  face.addColorStop(0, '#22384c');
  face.addColorStop(1, '#0c1c2c');
  ctx.fillStyle = face;
  ctx.strokeStyle = 'rgba(190,220,240,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const start = Math.PI * 0.75, sweep = Math.PI * 1.5;
  const frac = Math.max(0, Math.min(1, (opts.value - opts.min) / (opts.max - opts.min)));
  if (opts.dangerFrom !== undefined) {
    const dangerFrac = (opts.dangerFrom - opts.min) / (opts.max - opts.min);
    ctx.strokeStyle = RED;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 5, start, start + sweep * dangerFrac);
    ctx.stroke();
  }
  for (let i = 0; i <= 10; i++) {
    const a = start + sweep * (i / 10);
    const major = i % 5 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - (major ? 11 : 8)), cy + Math.sin(a) * (r - (major ? 11 : 8)));
    ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
    ctx.stroke();
  }
  const needle = start + sweep * frac;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255,190,70,0.8)';
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needle) * r * 0.22, cy - Math.sin(needle) * r * 0.22);
  ctx.lineTo(cx + Math.cos(needle) * (r - 12), cy + Math.sin(needle) * (r - 12));
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#e8f2f8';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  text(ctx, opts.digital, cx, cy + r * 0.52, 14.5, INK, 'center', 800);
  text(ctx, opts.label, cx, cy + r + 13, 10.5, DIM, 'center', 700);
}

function drawAttitude(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank);
  const pitchPx = plane.pitch * r * 0.55 + plane.vspeed * 0.35;
  ctx.fillStyle = '#3d7ab8';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7a5a3a';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.2;
  for (const off of [-0.45, 0.45]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, pitchPx + off * r);
    ctx.lineTo(r * 0.34, pitchPx + off * r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(190,220,240,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.20, cy); ctx.lineTo(cx - r * 0.20, cy + r * 0.16);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.20, cy); ctx.lineTo(cx + r * 0.20, cy + r * 0.16);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  text(ctx, 'ATTITUDE', cx, cy + r + 13, 10.5, DIM, 'center', 700);
}

function drawBar(ctx, x, y, w, label, frac, color) {
  text(ctx, label, x, y, 11, DIM, 'left', 800);
  const bx = x + 42, bw = w - 42;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, bx, y - 6, bw, 12, 6); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) {
    roundRect(ctx, bx, y - 6, Math.max(10, bw * Math.min(1, frac)), 12, 6); ctx.fill();
  }
  ctx.restore();
}

function drawWarnings(ctx, view, game) {
  if (game.screen !== 'play') return;
  const plane = game.plane;
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — nose down, add power', RED]);
  if (plane.fuel <= 0) warnings.push(['FUEL EMPTY — glide her home', RED]);
  else if (plane.fuel < 16) warnings.push(['LOW FUEL', AMBER]);
  if (game.terrainWarning) warnings.push(['TERRAIN — climb!', RED]);
  if (plane.hull < 35 && plane.hull > 0) warnings.push(['HULL CRITICAL — land gently', RED]);
  warnings.forEach(([msg, color], i) => {
    if (Math.sin(view.time * 6) > -0.35 || color !== RED) {
      text(ctx, msg, view.w / 2, view.h * 0.335 + i * 28, 19, color, 'center', 800);
    }
  });
}

function drawTouchControls(ctx, view, game) {
  const { w, h } = view;
  ctx.save();
  // Steering pad, bottom-left.
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(96, h - 196, 58, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(96, h - 196, 20, 0, Math.PI * 2); ctx.fill();
  // Throttle slider, right edge.
  const tx = w - 52, ty = h * 0.18, th = h * 0.56;
  ctx.strokeRect(tx - 13, ty, 26, th);
  ctx.fillStyle = AMBER;
  const fillH = th * game.plane.throttle;
  ctx.fillRect(tx - 13, ty + th - fillH, 26, fillH);
  // Drop button.
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = '#e2703a';
  ctx.beginPath(); ctx.arc(w - 118, h - 196, 44, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  text(ctx, 'DROP', w - 118, h - 196, 16, '#ffffff', 'center', 800);
  text(ctx, 'THR', w - 52, h * 0.18 - 18, 12, DIM, 'center', 800);
}

// ---------- Screens ----------

export function missionCardRect(view, index) {
  const cols = 3, rows = 2;
  const gap = 16;
  const cardW = Math.min(330, (view.w * 0.92 - gap * (cols - 1)) / cols);
  const cardH = Math.min(168, view.h * 0.235);
  const totalW = cardW * cols + gap * (cols - 1);
  const startX = (view.w - totalW) / 2;
  const startY = view.h * 0.335;
  const col = index % cols, row = Math.floor(index / cols);
  return {
    x: startX + col * (cardW + gap),
    y: startY + row * (cardH + gap),
    w: cardW, h: cardH,
  };
}

export function drawTitleScreen(ctx, view, game) {
  const { w, h } = view;
  ctx.save();
  const shadeGrad = ctx.createLinearGradient(0, 0, 0, h);
  shadeGrad.addColorStop(0, 'rgba(6,18,32,0.42)');
  shadeGrad.addColorStop(0.5, 'rgba(6,18,32,0.10)');
  shadeGrad.addColorStop(1, 'rgba(6,18,32,0.55)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  text(ctx, 'GLASSWING', w / 2, h * 0.115, Math.min(74, w * 0.062), '#ffffff', 'center', 900);
  text(ctx, 'T I D E   R E S C U E', w / 2, h * 0.115 + Math.min(52, w * 0.045), Math.min(30, w * 0.026), AMBER, 'center', 800);
  text(ctx, 'A rescue seaplane over a volcanic archipelago — rings, supply pods, winch lifts and landings that matter.',
    w / 2, h * 0.265, 15.5, INK, 'center', 600);

  MISSIONS.forEach((mission, i) => {
    const rect = missionCardRect(view, i);
    const locked = i > game.unlocked;
    const selected = i === game.selected;
    ctx.save();
    ctx.fillStyle = selected ? 'rgba(24,58,84,0.92)' : 'rgba(10,28,44,0.82)';
    ctx.strokeStyle = selected ? AMBER : PANEL_EDGE;
    ctx.lineWidth = selected ? 2.6 : 1.4;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.fill(); ctx.stroke();
    ctx.restore();
    const pad = 16;
    text(ctx, `MISSION ${i + 1}`, rect.x + pad, rect.y + 24, 11.5, MINT, 'left', 800);
    text(ctx, mission.name, rect.x + pad, rect.y + 50, 19, locked ? DIM : INK, 'left', 800);
    wrapText(ctx, mission.brief, rect.x + pad, rect.y + 78, rect.w - pad * 2, 13, 17, locked ? DIM : 'rgba(226,240,248,0.88)', 3);
    const best = game.best[mission.id];
    const foot = locked ? 'Locked — finish the mission before it'
      : best ? `Best ${best.score} · grade ${best.grade}` : 'Not flown yet';
    text(ctx, foot, rect.x + pad, rect.y + rect.h - 18, 12.5, locked ? DIM : AMBER, 'left', 700);
    text(ctx, mission.palette.toUpperCase(), rect.x + rect.w - pad, rect.y + 24, 11, DIM, 'right', 700);
  });

  text(ctx, 'Arrow keys choose · Enter flies · H help · M mute', w / 2, h - 34, 14.5, INK, 'center', 600);
}

export function drawBriefing(ctx, view, game) {
  const { w, h } = view;
  const mission = game.mission;
  const bw = Math.min(680, w * 0.86), bh = Math.min(430, h * 0.66);
  const x = (w - bw) / 2, y = (h - bh) / 2 - 30;
  panel(ctx, x, y, bw, bh, 18);
  text(ctx, `MISSION ${game.missionIndex + 1} — ${mission.palette.toUpperCase()}`, w / 2, y + 38, 13, MINT, 'center', 800);
  text(ctx, mission.name, w / 2, y + 74, 32, INK, 'center', 900);
  wrapText(ctx, mission.brief, x + 44, y + 116, bw - 88, 16, 23, 'rgba(230,242,250,0.94)', 3, 'center');
  let ly = y + 196;
  mission.objectives.forEach((obj, i) => {
    text(ctx, `${i + 1}.`, x + 70, ly, 15, AMBER, 'left', 800);
    text(ctx, obj.label, x + 98, ly, 15.5, INK, 'left', 600);
    text(ctx, obj.kind.toUpperCase(), x + bw - 70, ly, 12.5, MINT, 'right', 800);
    ly += 27;
  });
  text(ctx, `Fuel ${mission.fuel} · Pods ${mission.pods} · Wind ${mission.wind} kt · Time ${Math.floor(mission.time / 60)}:${String(mission.time % 60).padStart(2, '0')}`,
    w / 2, ly + 12, 14, DIM, 'center', 600);
  text(ctx, 'Enter / tap — take off        Esc — back', w / 2, y + bh - 30, 16, AMBER, 'center', 800);
}

export function drawPause(ctx, view, game) {
  const { w, h } = view;
  ctx.save();
  ctx.fillStyle = 'rgba(5,14,24,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  panel(ctx, w / 2 - 240, h / 2 - 170, 480, 300, 18);
  text(ctx, 'PAUSED', w / 2, h / 2 - 118, 34, INK, 'center', 900);
  text(ctx, game.mission.name, w / 2, h / 2 - 80, 16, MINT, 'center', 700);
  const lines = [
    'P / Esc — resume',
    'R — restart mission',
    'H — controls help',
    'Q — abandon to mission board',
    game.muted ? 'M — sound on' : 'M — mute',
  ];
  lines.forEach((line, i) => text(ctx, line, w / 2, h / 2 - 34 + i * 34, 16.5, INK, 'center', 600));
}

export function drawHelp(ctx, view) {
  const { w, h } = view;
  ctx.save();
  ctx.fillStyle = 'rgba(5,14,24,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  const bw = Math.min(640, w * 0.88), bh = 430;
  const x = (w - bw) / 2, y = (h - bh) / 2;
  panel(ctx, x, y, bw, bh, 18);
  text(ctx, 'HOW TO FLY HER', w / 2, y + 42, 27, INK, 'center', 900);
  HELP_LINES.forEach(([key, what], i) => {
    const ly = y + 92 + i * 40;
    text(ctx, key, x + 44, ly, 15.5, AMBER, 'left', 800);
    text(ctx, what, x + 168, ly, 15, INK, 'left', 600);
  });
  text(ctx, 'Speed is life: below the red arc she stalls. Bank to turn, climb gently, land slow and level.',
    w / 2, y + bh - 58, 13.5, MINT, 'center', 600);
  text(ctx, 'H / Esc — back', w / 2, y + bh - 28, 15, DIM, 'center', 700);
}

export function drawResults(ctx, view, game) {
  const { w, h } = view;
  const result = game.result;
  if (!result) return;
  ctx.save();
  ctx.fillStyle = 'rgba(5,14,24,0.42)';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  const bw = Math.min(620, w * 0.88), bh = Math.min(566, h * 0.88);
  const x = (w - bw) / 2, y = Math.max(18, (h - bh) / 2 - 18);
  panel(ctx, x, y, bw, bh, 20);
  text(ctx, result.success ? 'MISSION COMPLETE' : 'MISSION OVER', w / 2, y + 38, 15, result.success ? MINT : RED, 'center', 800);
  text(ctx, result.headline, w / 2, y + 76, 30, INK, 'center', 900);
  // Grade medallion.
  const gx = w / 2, gy = y + 142;
  ctx.save();
  ctx.fillStyle = result.success ? 'rgba(255,214,110,0.16)' : 'rgba(255,106,94,0.14)';
  ctx.strokeStyle = result.success ? AMBER : RED;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(gx, gy, 42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
  text(ctx, result.grade, gx, gy + 2, 48, result.success ? AMBER : RED, 'center', 900);
  text(ctx, result.gradeWord, gx, gy + 64, 15, DIM, 'center', 600);

  let ly = y + 238;
  for (const [label, value] of result.lines) {
    text(ctx, label, x + 64, ly, 14.5, DIM, 'left', 600);
    text(ctx, value, x + bw - 64, ly, 14.5, INK, 'right', 800);
    ly += 24;
  }
  text(ctx, `SCORE  ${game.score}`, w / 2, ly + 8, 23, AMBER, 'center', 900);
  const next = result.success && game.missionIndex < MISSIONS.length - 1;
  text(ctx, next ? 'Enter — next mission · R — fly again · Q — board'
    : 'Enter / R — fly again · Q — mission board',
  w / 2, y + bh - 30, 15.5, INK, 'center', 700);
}

function wrapText(ctx, str, x, y, maxWidth, size, lineHeight, color, maxLines, align = 'left') {
  ctx.save();
  ctx.font = `600 ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    } else line = trial;
  }
  if (line && lines.length < maxLines) lines.push(line);
  ctx.restore();
  lines.forEach((l, i) => {
    text(ctx, l, align === 'center' ? x + maxWidth / 2 : x, y + i * lineHeight, size, color, align, 600);
  });
  return lines.length;
}
