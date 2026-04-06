import { Palette } from '@/lib/colors';

export function drawMatrix(
  ctx: CanvasRenderingContext2D,
  frequencyData: Uint8Array,
  width: number,
  height: number,
  palette: Palette
) {
  const cols = 40;
  const rows = 20;
  const cellW = width / cols;
  const cellH = height / rows;
  const padding = 2;

  // Bass for global pulse
  let bassEnergy = 0;
  for (let i = 0; i < 8; i++) bassEnergy += frequencyData[i];
  bassEnergy /= (8 * 255);

  ctx.save();

  for (let col = 0; col < cols; col++) {
    const dataIndex = Math.floor((col / cols) * frequencyData.length * 0.6);
    const value = frequencyData[dataIndex] / 255;
    const activeCells = Math.floor(value * rows);

    for (let row = 0; row < rows; row++) {
      const x = col * cellW + padding;
      const y = (rows - 1 - row) * cellH + padding;
      const w = cellW - padding * 2;
      const h = cellH - padding * 2;

      if (row < activeCells) {
        const intensity = row / rows;

        if (intensity > 0.8) {
          ctx.fillStyle = palette.primary;
          ctx.shadowColor = palette.glow;
          ctx.shadowBlur = 12;
        } else if (intensity > 0.55) {
          ctx.fillStyle = palette.secondary;
          ctx.shadowColor = palette.glow;
          ctx.shadowBlur = 6;
        } else if (intensity > 0.3) {
          ctx.fillStyle = palette.accent;
          ctx.shadowColor = palette.glow;
          ctx.shadowBlur = 2;
        } else {
          ctx.fillStyle = palette.accent + 'cc';
          ctx.shadowBlur = 0;
        }

        // Pulse scale on beat
        const pulsePad = bassEnergy > 0.4 ? -1 : 0;
        ctx.fillRect(x + pulsePad, y + pulsePad, w - pulsePad * 2, h - pulsePad * 2);
      } else {
        // Inactive cells: very subtle grid
        ctx.fillStyle = palette.accent + '0a';
        ctx.shadowBlur = 0;
        ctx.fillRect(x, y, w, h);
      }
    }
  }

  // Additive glow layer on top row of active bars
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.15;
  for (let col = 0; col < cols; col++) {
    const dataIndex = Math.floor((col / cols) * frequencyData.length * 0.6);
    const value = frequencyData[dataIndex] / 255;
    const activeCells = Math.floor(value * rows);
    if (activeCells > rows * 0.5) {
      const x = col * cellW;
      const topY = (rows - activeCells) * cellH;
      const glowGrad = ctx.createLinearGradient(x, topY, x, topY + cellH * 3);
      glowGrad.addColorStop(0, palette.glow);
      glowGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(x, topY, cellW, cellH * 3);
    }
  }

  ctx.restore();
  ctx.shadowBlur = 0;
}
