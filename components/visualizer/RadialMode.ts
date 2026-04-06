import { Palette } from '@/lib/colors';

export function drawRadial(
  ctx: CanvasRenderingContext2D,
  frequencyData: Uint8Array,
  width: number,
  height: number,
  palette: Palette
) {
  if (!width || !height || !isFinite(width) || !isFinite(height) || width < 2 || height < 2) return;

  const cx = width / 2;
  const cy = height / 2;
  if (!isFinite(cx) || !isFinite(cy)) return;
  const rings = 4;
  const baseRadius = Math.max(1, Math.min(width, height) * 0.08);
  const colors = [palette.accent, palette.secondary, palette.primary, palette.glow];
  const alphas = [0.2, 0.4, 0.7, 0.9];

  // Bass energy for center pulse
  let bassEnergy = 0;
  for (let i = 0; i < 8; i++) bassEnergy += frequencyData[i];
  bassEnergy /= (8 * 255);

  // Rotating base angle
  const rotBase = performance.now() * 0.0003;

  // Additive blending for the glow
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Inner glow
  const glowR = Math.max(1, baseRadius + bassEnergy * 60);
  const innerGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
  innerGlow.addColorStop(0, palette.glow + '40');
  innerGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = innerGlow;
  ctx.globalAlpha = 0.3 + bassEnergy * 0.3;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(1, baseRadius + bassEnergy * 80), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (let ring = 0; ring < rings; ring++) {
    const radius = baseRadius + ring * 45 + bassEnergy * 15;
    const points = 180;

    ctx.beginPath();
    ctx.strokeStyle = colors[ring];
    ctx.lineWidth = ring === rings - 1 ? 2.5 : 1.5;
    ctx.globalAlpha = alphas[ring];
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = ring === rings - 1 ? 20 : 8;

    for (let i = 0; i <= points; i++) {
      const angle = (i / points) * Math.PI * 2 - Math.PI / 2 + rotBase * (ring % 2 === 0 ? 1 : -1);
      const dataIndex = Math.floor((i / points) * frequencyData.length * 0.5);
      const value = frequencyData[dataIndex] / 255;
      const r = radius + value * (60 + ring * 15) * (1 + bassEnergy * 0.5);
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.closePath();
    ctx.stroke();

    // Fill the outermost ring with very subtle color
    if (ring === rings - 1) {
      ctx.save();
      ctx.globalAlpha = 0.03;
      ctx.fillStyle = palette.primary;
      ctx.fill();
      ctx.restore();
    }
  }

  // Center pulsing orb
  const pulseR = Math.max(1, 6 + bassEnergy * 25);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const orbGradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, pulseR);
  orbGradient.addColorStop(0, '#ffffff');
  orbGradient.addColorStop(0.3, palette.primary);
  orbGradient.addColorStop(1, 'transparent');
  ctx.fillStyle = orbGradient;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Decorative ring markers at 45-degree intervals
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = palette.primary;
  const markerRadius = baseRadius + rings * 45 + 40;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + rotBase * 0.5;
    const mx = cx + Math.cos(angle) * markerRadius;
    const my = cy + Math.sin(angle) * markerRadius;
    ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
  }
  ctx.restore();

  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}
