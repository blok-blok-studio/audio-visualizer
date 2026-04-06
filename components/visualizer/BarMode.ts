import { Palette } from '@/lib/colors';

export function drawBars(
  ctx: CanvasRenderingContext2D,
  frequencyData: Uint8Array,
  width: number,
  height: number,
  palette: Palette
) {
  const barCount = 64;
  const gap = 3;
  const barWidth = (width - gap * barCount) / barCount;
  const blockHeight = 5;
  const blockGap = 2;
  const maxHeight = height * 0.85;

  // Mirror bars from center
  const centerX = width / 2;

  for (let i = 0; i < barCount / 2; i++) {
    const dataIndex = Math.floor((i / (barCount / 2)) * frequencyData.length * 0.6);
    const value = frequencyData[dataIndex] / 255;
    const barHeight = value * maxHeight;
    const blocks = Math.floor(barHeight / (blockHeight + blockGap));

    // Draw on both sides of center
    for (const side of [-1, 1]) {
      const baseX = centerX + side * (i * (barWidth + gap) + gap / 2);
      const x = side === -1 ? baseX - barWidth : baseX;

      for (let b = 0; b < blocks; b++) {
        const y = height - (b + 1) * (blockHeight + blockGap);
        const intensity = b / Math.max(blocks, 1);

        if (intensity > 0.8) {
          ctx.fillStyle = palette.primary;
          ctx.shadowColor = palette.glow;
          ctx.shadowBlur = 12;
        } else if (intensity > 0.5) {
          ctx.fillStyle = palette.secondary;
          ctx.shadowColor = palette.glow;
          ctx.shadowBlur = 6;
        } else if (intensity > 0.25) {
          ctx.fillStyle = palette.accent;
          ctx.shadowBlur = 2;
        } else {
          ctx.fillStyle = palette.accent + 'aa';
          ctx.shadowBlur = 0;
        }

        ctx.fillRect(x, y, barWidth, blockHeight);
      }

      // Reflection (subtle)
      if (blocks > 0) {
        ctx.save();
        ctx.globalAlpha = 0.1;
        ctx.globalCompositeOperation = 'lighter';
        const reflectHeight = Math.min(blocks * 3, 40);
        const gradient = ctx.createLinearGradient(x, height, x, height + reflectHeight);
        gradient.addColorStop(0, palette.primary);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.fillRect(x, height - 4, barWidth, reflectHeight);
        ctx.restore();
      }
    }
  }
  ctx.shadowBlur = 0;
}
