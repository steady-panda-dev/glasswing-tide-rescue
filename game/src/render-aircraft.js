// The Glasswing herself: a rescue seaplane with translucent solar wings,
// twin floats, a spinning prop and lit nav lights, seen from chase view.

import { terrainHeight } from './world.js';
import { project } from './render-world.js';

export function drawAircraftShadow(ctx, view) {
  const { plane } = view;
  const ground = terrainHeight(plane.x, plane.y);
  const heightAbove = Math.max(0, plane.alt - ground);
  const p = project(view, plane.x + 26, plane.y + 18, ground);
  if (!p) return;
  const fade = Math.max(0, 1 - heightAbove / 520);
  if (fade <= 0.02) return;
  ctx.save();
  ctx.fillStyle = `rgba(8,22,34,${0.34 * fade})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 74 * fade + 18, 15 * fade + 4, -plane.bank * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 26 * fade + 7, 34 * fade + 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawAircraft(ctx, view, game) {
  const { w, h, plane, time } = view;
  const shakeX = Math.sin(time * 47) * plane.shake * 5;
  const shakeY = Math.cos(time * 39) * plane.shake * 4;
  const cx = w / 2 + plane.bank * w * 0.035 + shakeX;
  const cy = h * 0.615 - plane.pitch * h * 0.028 + shakeY;
  const s = Math.min(w, h) / 720 * 1.06;   // aircraft scale unit

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.82);
  const pitchSquash = 1 - Math.abs(plane.pitch) * 0.10;
  ctx.scale(1, pitchSquash);

  drawFloats(ctx, s, plane);
  drawWing(ctx, s, plane, time, -1);
  drawWing(ctx, s, plane, time, 1);
  drawFuselage(ctx, s, plane, game);
  drawTail(ctx, s, plane);
  drawPropeller(ctx, s, plane, time);
  drawNavLights(ctx, s, time);
  if (game.winch.active) drawWinchCable(ctx, s, game, time);
  ctx.restore();

  // Speed streaks at the frame edges when she is really moving.
  if (plane.speed > 96 && game.screen === 'play') {
    ctx.save();
    ctx.strokeStyle = `rgba(235,248,255,${Math.min(0.4, (plane.speed - 96) / 90)})`;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const y = ((i * 97.3 + time * 640) % h);
      const x = side < 0 ? (i * 37) % (w * 0.13) : w - ((i * 41) % (w * 0.13));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - side * 8, y + 44 + plane.speed * 0.3);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawWing(ctx, s, plane, time, side) {
  // Translucent glass-solar wing with visible ribs; flexes with load.
  const flex = Math.sin(time * 2.2) * 2.2 * s + Math.abs(plane.bank) * 7 * s;
  const rootX = side * 26 * s, tipX = side * 196 * s;
  const rootY = -16 * s, tipY = -30 * s - flex;
  ctx.save();
  const grad = ctx.createLinearGradient(rootX, 0, tipX, 0);
  grad.addColorStop(0, 'rgba(140,220,235,0.88)');
  grad.addColorStop(0.55, 'rgba(110,200,230,0.62)');
  grad.addColorStop(1, 'rgba(190,240,250,0.78)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(rootX, rootY - 13 * s);
  ctx.quadraticCurveTo(side * 120 * s, rootY - 26 * s - flex * 0.6, tipX, tipY - 7 * s);
  ctx.quadraticCurveTo(tipX + side * 10 * s, tipY + 4 * s, tipX - side * 6 * s, tipY + 13 * s);
  ctx.quadraticCurveTo(side * 110 * s, rootY + 17 * s - flex * 0.5, rootX, rootY + 15 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(240,252,255,0.9)';
  ctx.lineWidth = 2.2 * s;
  ctx.stroke();
  // Solar cell ribs.
  ctx.strokeStyle = 'rgba(70,130,170,0.55)';
  ctx.lineWidth = 1.4 * s;
  for (let i = 1; i <= 6; i++) {
    const t = i / 7;
    const x = rootX + (tipX - rootX) * t;
    const yTop = (rootY - 13 * s) + ((tipY - 7 * s) - (rootY - 13 * s)) * t;
    const yBot = (rootY + 15 * s) + ((tipY + 13 * s) - (rootY + 15 * s)) * t;
    ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x - side * 5 * s, yBot); ctx.stroke();
  }
  // Rescue-orange tip and aileron line.
  ctx.fillStyle = '#e2703a';
  ctx.beginPath();
  ctx.ellipse(tipX - side * 8 * s, tipY + 3 * s, 15 * s, 9 * s, side * -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,40,0.5)';
  ctx.beginPath();
  ctx.moveTo(side * 92 * s, rootY + 8 * s - flex * 0.4);
  ctx.quadraticCurveTo(side * 150 * s, tipY + 10 * s, tipX - side * 18 * s, tipY + 11 * s);
  ctx.stroke();
  ctx.restore();
}

function drawFloats(ctx, s, plane) {
  for (const side of [-1, 1]) {
    const x = side * 52 * s;
    // Struts.
    ctx.strokeStyle = '#5a6a74';
    ctx.lineWidth = 4.5 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 20 * s, 26 * s); ctx.lineTo(x, 62 * s);
    ctx.moveTo(side * 34 * s, 8 * s); ctx.lineTo(x + side * 4 * s, 60 * s);
    ctx.stroke();
    // Float body with an orange nose.
    const grad = ctx.createLinearGradient(x - 13 * s, 0, x + 13 * s, 0);
    grad.addColorStop(0, '#cfd9de'); grad.addColorStop(0.5, '#f4f7f5'); grad.addColorStop(1, '#aebbc2');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, 72 * s, 14 * s, 30 * s, side * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2703a';
    ctx.beginPath();
    ctx.ellipse(x, 94 * s, 11 * s, 13 * s, side * 0.06, 0, Math.PI);
    ctx.fill();
    if (plane.splash > 0.05) {
      ctx.fillStyle = `rgba(235,250,252,${0.75 * plane.splash})`;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI - Math.PI * 0.1;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * 34 * s * plane.splash,
          96 * s + Math.sin(a) * 10 * s,
          (5 + i) * s * plane.splash, 3.4 * s, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawFuselage(ctx, s, plane, game) {
  // Hull: rounded boat body, white over rescue orange, seen from behind-above.
  const grad = ctx.createLinearGradient(-34 * s, 0, 34 * s, 0);
  grad.addColorStop(0, '#b9c6cc');
  grad.addColorStop(0.32, '#f7f4ea');
  grad.addColorStop(0.62, '#ffffff');
  grad.addColorStop(1, '#9fb2ba');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -58 * s);
  ctx.bezierCurveTo(30 * s, -52 * s, 38 * s, -18 * s, 34 * s, 22 * s);
  ctx.bezierCurveTo(30 * s, 58 * s, 16 * s, 78 * s, 0, 82 * s);
  ctx.bezierCurveTo(-16 * s, 78 * s, -30 * s, 58 * s, -34 * s, 22 * s);
  ctx.bezierCurveTo(-38 * s, -18 * s, -30 * s, -52 * s, 0, -58 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,90,100,0.55)';
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();

  // Orange cheatline and rescue cross on the spine.
  ctx.fillStyle = '#e2703a';
  ctx.beginPath();
  ctx.ellipse(0, 46 * s, 27 * s, 13 * s, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#d8433a';
  ctx.fillRect(-4.5 * s, 22 * s, 9 * s, 27 * s);
  ctx.fillRect(-13.5 * s, 31 * s, 27 * s, 9 * s);

  // Canopy glass with the pilot's helmet inside.
  const glass = ctx.createLinearGradient(-20 * s, -52 * s, 20 * s, -8 * s);
  glass.addColorStop(0, 'rgba(160,225,245,0.95)');
  glass.addColorStop(0.5, 'rgba(70,140,190,0.92)');
  glass.addColorStop(1, 'rgba(35,85,135,0.95)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -30 * s, 21 * s, 27 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,252,255,0.85)';
  ctx.lineWidth = 2 * s;
  ctx.stroke();
  // Pilot helmet and shoulders.
  ctx.fillStyle = '#f2f0e6';
  ctx.beginPath(); ctx.arc(0, -22 * s, 9.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e2703a';
  ctx.beginPath(); ctx.arc(0, -24 * s, 9.5 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = '#31597a';
  ctx.beginPath(); ctx.ellipse(0, -6 * s, 13 * s, 8 * s, 0, 0, Math.PI); ctx.fill();
  // Canopy shine.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-8 * s, -40 * s, 5 * s, 13 * s, 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Engine cowling ring ahead of the canopy.
  ctx.fillStyle = '#e2703a';
  ctx.beginPath(); ctx.ellipse(0, -56 * s, 17 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a4a2a';
  ctx.beginPath(); ctx.ellipse(0, -57 * s, 10 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();

  // Survivors aboard show as extra helmets behind the pilot.
  if (game.survivors > 0) {
    for (let i = 0; i < Math.min(3, game.survivors); i++) {
      const x = (i - 1) * 15 * s;
      ctx.fillStyle = ['#ffd66e', '#7ef0c1', '#f2a0b5'][i];
      ctx.beginPath(); ctx.arc(x, 8 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
  void plane;
}

function drawTail(ctx, s, plane) {
  // Vertical fin rising toward the camera, rudder deflected by bank input.
  ctx.save();
  ctx.translate(0, 58 * s);
  ctx.fillStyle = '#e2703a';
  ctx.beginPath();
  ctx.moveTo(-6 * s, 26 * s);
  ctx.quadraticCurveTo(-4 * s, -34 * s, 7 * s, -52 * s);
  ctx.quadraticCurveTo(20 * s, -40 * s, 15 * s, 20 * s);
  ctx.quadraticCurveTo(4 * s, 30 * s, -6 * s, 26 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f7f4ea';
  ctx.beginPath();
  ctx.ellipse(6 * s, -18 * s, 6.5 * s, 15 * s, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8433a';
  ctx.fillRect(3.4 * s, -27 * s, 5.2 * s, 18 * s);
  ctx.fillRect(-0.5 * s, -21 * s, 13 * s, 5.2 * s);
  // Horizontal stabilisers.
  for (const side of [-1, 1]) {
    ctx.fillStyle = 'rgba(150,215,235,0.9)';
    ctx.beginPath();
    ctx.moveTo(side * 8 * s, 18 * s);
    ctx.lineTo(side * 74 * s, 6 * s - plane.pitch * 5 * s);
    ctx.lineTo(side * 78 * s, 17 * s - plane.pitch * 5 * s);
    ctx.lineTo(side * 10 * s, 30 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(240,252,255,0.8)';
    ctx.lineWidth = 1.6 * s;
    ctx.stroke();
  }
  ctx.restore();
}

function drawPropeller(ctx, s, plane, time) {
  const rpm = 6 + plane.throttle * 30;
  const angle = time * rpm;
  ctx.save();
  ctx.translate(0, -58 * s);
  // Blur disc.
  const disc = ctx.createRadialGradient(0, 0, 4 * s, 0, 0, 46 * s);
  disc.addColorStop(0, 'rgba(220,235,240,0.05)');
  disc.addColorStop(0.8, `rgba(220,235,240,${0.10 + plane.throttle * 0.13})`);
  disc.addColorStop(1, 'rgba(220,235,240,0)');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.ellipse(0, 0, 47 * s, 40 * s, 0, 0, Math.PI * 2); ctx.fill();
  // Three blades, caught mid-spin.
  ctx.fillStyle = 'rgba(44,52,60,0.88)';
  for (let i = 0; i < 3; i++) {
    const a = angle + (i / 3) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -26 * s, 5.5 * s, 22 * s, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd66e';
    ctx.beginPath(); ctx.ellipse(2 * s, -44 * s, 4.6 * s, 5 * s, 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(44,52,60,0.88)';
  }
  ctx.fillStyle = '#e2703a';
  ctx.beginPath(); ctx.arc(0, 0, 7.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff2d8';
  ctx.beginPath(); ctx.arc(-2 * s, -2 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawNavLights(ctx, s, time) {
  const blink = Math.sin(time * 4.4) > 0.55;
  // Port red, starboard green, tail white strobe.
  glowDot(ctx, -196 * s, -28 * s, '#ff5040', 5 * s);
  glowDot(ctx, 196 * s, -28 * s, '#40ff88', 5 * s);
  if (blink) glowDot(ctx, 0, 84 * s, '#ffffff', 6.5 * s);
  if (Math.sin(time * 2.2) > 0.2) glowDot(ctx, 6 * s, 2 * s, '#ff4030', 4.5 * s);
}

function glowDot(ctx, x, y, color, r) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = r * 3.2;
  ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawWinchCable(ctx, s, game, time) {
  const sway = Math.sin(time * 1.8) * 16 * s;
  const length = (70 + game.winch.progress * 120) * s;
  ctx.save();
  ctx.strokeStyle = 'rgba(240,244,246,0.9)';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.moveTo(30 * s, 30 * s);
  ctx.quadraticCurveTo(38 * s + sway * 0.4, 30 * s + length * 0.55, 34 * s + sway, 30 * s + length);
  ctx.stroke();
  // Rescue strop and survivor rising.
  const hx = 34 * s + sway, hy = 30 * s + length;
  ctx.strokeStyle = '#ffd66e';
  ctx.lineWidth = 3.4 * s;
  ctx.beginPath(); ctx.arc(hx, hy + 8 * s, 9 * s, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffd9a8';
  ctx.beginPath(); ctx.arc(hx, hy + 2 * s, 5.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d8433a';
  ctx.fillRect(hx - 5 * s, hy + 7 * s, 10 * s, 13 * s);
  ctx.restore();
}
