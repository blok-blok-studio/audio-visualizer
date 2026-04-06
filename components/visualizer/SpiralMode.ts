import { Palette } from '@/lib/colors';

let rotation = 0;

export function drawSpiral(
  ctx: CanvasRenderingContext2D,
  frequencyData: Uint8Array,
  width: number,
  height: number,
  palette: Palette
) {
  if (width <= 0 || height <= 0 || !isFinite(width) || !isFinite(height)) return;

  const cx = width / 2;
  const cy = height / 2;

  // Bass energy
  let bassEnergy = 0;
  for (let i = 0; i < 8; i++) bassEnergy += frequencyData[i];
  bassEnergy /= (8 * 255);

  // Mid energy
  let midEnergy = 0;
  for (let i = 8; i < 40; i++) midEnergy += frequencyData[i];
  midEnergy /= (32 * 255);

  rotation += 0.003 + bassEnergy * 0.025;

  const arms = 4;
  const pointsPerArm = 150;
  const maxRadius = Math.min(width, height) * 0.42;
  const colors = [palette.primary, palette.secondary, palette.glow, palette.accent];

  // Background glow at center
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const centerGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, 80 + bassEnergy * 60));
  centerGlow.addColorStop(0, palette.glow + '30');
  centerGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = centerGlow;
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 100 + bassEnergy * 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (let arm = 0; arm < arms; arm++) {
    ctx.beginPath();
    ctx.strokeStyle = colors[arm];
    ctx.lineWidth = arm === 0 || arm === 2 ? 2 : 1.5;
    ctx.globalAlpha = arm < 2 ? 0.85 : 0.5;
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = arm === 0 ? 14 : 6;

    const armOffset = (arm / arms) * Math.PI * 2;
    const spiralDir = arm % 2 === 0 ? 1 : -1;

    for (let i = 0; i < pointsPerArm; i++) {
      const t = i / pointsPerArm;
      const angle = t * Math.PI * 7 * spiralDir + rotation + armOffset;
      const dataIndex = Math.floor(t * frequencyData.length * 0.5);
      const value = frequencyData[dataIndex] / 255;
      const radius = t * maxRadius * (0.5 + bassEnergy * 0.6) + value * 35;

      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.stroke();
  }

  // Orbiting dots
  ctx.save();
  ctx.globalAlpha = 0.6;
  const dotCount = 16;
  for (let i = 0; i < dotCount; i++) {
    const angle = (i / dotCount) * Math.PI * 2 + rotation * 2;
    const dataIndex = Math.floor((i / dotCount) * frequencyData.length * 0.3);
    const value = frequencyData[dataIndex] / 255;
    const orbitR = 60 + value * 100 + bassEnergy * 30;
    const dx = cx + Math.cos(angle) * orbitR;
    const dy = cy + Math.sin(angle) * orbitR;
    const dotSize = 2 + value * 4;

    ctx.fillStyle = i % 2 === 0 ? palette.primary : palette.glow;
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = 8;
    ctx.fillRect(dx - dotSize / 2, dy - dotSize / 2, dotSize, dotSize);
  }
  ctx.restore();

  // Center pulse orb
  const pulseRadius = Math.max(1, 8 + bassEnergy * 25);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const orbGradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, pulseRadius);
  orbGradient.addColorStop(0, '#ffffff');
  orbGradient.addColorStop(0.4, palette.primary);
  orbGradient.addColorStop(1, 'transparent');
  ctx.fillStyle = orbGradient;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(cx, cy, pulseRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}
