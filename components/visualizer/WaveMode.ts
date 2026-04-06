import { Palette } from '@/lib/colors';

export function drawWaveform(
  ctx: CanvasRenderingContext2D,
  timeData: Uint8Array,
  width: number,
  height: number,
  palette: Palette
) {
  const colors = [palette.accent, palette.secondary, palette.primary, palette.glow];
  const offsets = [-25, -10, 5, 20];
  const alphas = [0.2, 0.4, 0.7, 0.9];
  const lineWidths = [1, 1.5, 2, 2.5];

  // Draw a subtle filled area under the main waveform
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  const fillSliceWidth = width / timeData.length;
  let fillX = 0;
  ctx.moveTo(0, height);
  for (let i = 0; i < timeData.length; i++) {
    const v = timeData[i] / 128.0;
    const y = (v * height) / 2;
    ctx.lineTo(fillX, y);
    fillX += fillSliceWidth;
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  const fillGradient = ctx.createLinearGradient(0, 0, 0, height);
  fillGradient.addColorStop(0, palette.primary + '08');
  fillGradient.addColorStop(0.5, palette.accent + '04');
  fillGradient.addColorStop(1, 'transparent');
  ctx.fillStyle = fillGradient;
  ctx.fill();
  ctx.restore();

  // Draw multiple layered waveform lines
  for (let idx = 0; idx < colors.length; idx++) {
    ctx.beginPath();
    ctx.lineWidth = lineWidths[idx];
    ctx.strokeStyle = colors[idx];
    ctx.globalAlpha = alphas[idx];
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = idx === colors.length - 1 ? 15 : idx === colors.length - 2 ? 8 : 3;

    const sliceWidth = width / timeData.length;
    let x = 0;

    for (let i = 0; i < timeData.length; i++) {
      const v = timeData[i] / 128.0;
      const y = (v * height) / 2 + offsets[idx];

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        const prevX = x - sliceWidth;
        const prevY = ((timeData[i - 1] / 128.0) * height) / 2 + offsets[idx];
        const cpX = (prevX + x) / 2;
        ctx.quadraticCurveTo(prevX, prevY, cpX, (prevY + y) / 2);
      }
      x += sliceWidth;
    }

    ctx.stroke();
  }

  // Draw frequency dots along the center line
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = palette.primary;
  const dotSpacing = width / 64;
  for (let i = 0; i < 64; i++) {
    const x = i * dotSpacing + dotSpacing / 2;
    const centerY = height / 2;
    const value = timeData[Math.floor((i / 64) * timeData.length)] / 128;
    const dotSize = 1 + Math.abs(value - 1) * 4;
    ctx.fillRect(x - dotSize / 2, centerY - dotSize / 2, dotSize, dotSize);
  }
  ctx.restore();

  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}
