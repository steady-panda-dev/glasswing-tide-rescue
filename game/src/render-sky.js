// Sky rendering: gradient, sun or moon, stars, aurora ribbons, far clouds.
// The horizon tilts with the plane's bank, so the whole world rolls honestly.

export function drawSky(ctx, view) {
  const { w, h, horizon, palette, plane, time } = view;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
  grad.addColorStop(0, palette.skyTop);
  grad.addColorStop(0.55, palette.skyMid);
  grad.addColorStop(0.86, palette.skyLow);
  grad.addColorStop(1, palette.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (palette.stars > 0) drawStars(ctx, view);
  if (palette.aurora > 0) drawAurora(ctx, view);
  drawSun(ctx, view);
  drawFarCloudBand(ctx, view);

  // A soft haze band sitting on the horizon line.
  const haze = ctx.createLinearGradient(0, horizon - h * 0.09, 0, horizon + h * 0.05);
  haze.addColorStop(0, palette.fog + '0)');
  haze.addColorStop(0.75, palette.fog + '0.34)');
  haze.addColorStop(1, palette.fog + '0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - h * 0.09, w, h * 0.14);
  void plane; void time;
}

function drawStars(ctx, view) {
  const { w, horizon, palette, plane } = view;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  // Fixed star field, scrolled by heading so turning sweeps the sky.
  const offset = -(plane.heading / (Math.PI * 2)) * w * 2;
  for (let i = 0; i < 190; i++) {
    const seed = i * 137.508;
    const x = ((seed * 7.13 + offset) % (w * 1.4) + w * 1.4) % (w * 1.4) - w * 0.2;
    const y = ((seed * 3.71) % 1) * horizon * 0.92;
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(view.time * 1.4 + i));
    ctx.globalAlpha = palette.stars * twinkle * (1 - y / (horizon + 1)) * 0.95;
    const r = (i % 9 === 0) ? 1.9 : 1.05;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawAurora(ctx, view) {
  const { w, horizon, palette, time } = view;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let band = 0; band < 3; band++) {
    const baseY = horizon * (0.16 + band * 0.13);
    const amp = horizon * (0.05 + band * 0.02);
    const grad = ctx.createLinearGradient(0, baseY - amp * 2, 0, baseY + amp * 3.2);
    const hue = band === 1 ? '120,255,190' : '70,230,200';
    grad.addColorStop(0, `rgba(${hue},0)`);
    grad.addColorStop(0.45, `rgba(${hue},${0.20 * palette.aurora})`);
    grad.addColorStop(1, `rgba(90,140,255,0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-40, baseY);
    for (let x = -40; x <= w + 40; x += 26) {
      const y = baseY + Math.sin(x * 0.004 + time * 0.35 + band * 1.7) * amp
        + Math.sin(x * 0.011 - time * 0.22) * amp * 0.4;
      ctx.lineTo(x, y);
    }
    for (let x = w + 40; x >= -40; x -= 26) {
      const y = baseY + amp * 3.1 + Math.sin(x * 0.004 + time * 0.35 + band * 1.7) * amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawSun(ctx, view) {
  const { w, horizon, palette, plane } = view;
  const [azimuthDeg, elevation] = palette.sun;
  let rel = (azimuthDeg * Math.PI / 180) - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) > 1.45) return;
  const x = w / 2 + Math.tan(rel) * view.focal;
  const y = horizon - elevation * view.h * 0.62 + plane.pitch * view.h * 0.05;
  const isMoon = elevation < 0;
  const radius = isMoon ? view.h * 0.035 : view.h * 0.052;

  ctx.save();
  const glow = ctx.createRadialGradient(x, y, radius * 0.4, x, y, radius * (isMoon ? 4 : 7));
  glow.addColorStop(0, isMoon ? 'rgba(210,230,255,0.5)' : 'rgba(255,220,150,0.75)');
  glow.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, radius * (isMoon ? 4 : 7), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = palette.sunColor;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  if (isMoon) {
    ctx.fillStyle = palette.skyMid;
    ctx.beginPath(); ctx.arc(x + radius * 0.45, y - radius * 0.25, radius * 0.82, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,220,245,0.5)';
    ctx.beginPath(); ctx.arc(x - radius * 0.3, y + radius * 0.3, radius * 0.16, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  view.sunScreen = { x, y, rel, elevation };
}

function drawFarCloudBand(ctx, view) {
  const { w, horizon, palette, plane, time } = view;
  ctx.save();
  const offset = -(plane.heading / (Math.PI * 2)) * w * 1.6 + time * 2.2;
  for (let i = 0; i < 15; i++) {
    const seed = i * 89.3;
    const x = (((seed * 11.7 + offset) % (w * 1.5)) + w * 1.5) % (w * 1.5) - w * 0.25;
    const y = horizon * (0.30 + ((seed * 0.37) % 1) * 0.46);
    const s = w * (0.032 + ((seed * 0.53) % 1) * 0.045);
    ctx.fillStyle = palette.cloudShade;
    puff(ctx, x, y + s * 0.16, s * 1.04);
    ctx.fillStyle = palette.cloud;
    puff(ctx, x, y, s);
  }
  ctx.restore();
}

function puff(ctx, x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, s, s * 0.30, 0, 0, Math.PI * 2);
  ctx.ellipse(x - s * 0.45, y + s * 0.08, s * 0.55, s * 0.22, 0, 0, Math.PI * 2);
  ctx.ellipse(x + s * 0.48, y + s * 0.06, s * 0.6, s * 0.24, 0, 0, Math.PI * 2);
  ctx.ellipse(x + s * 0.05, y - s * 0.16, s * 0.5, s * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
}
