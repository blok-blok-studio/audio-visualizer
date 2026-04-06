import { Palette } from './colors';

// ─── SCANLINES ───────────────────────────────────────────
export function drawScanlines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opacity = 0.15
) {
  ctx.save();
  ctx.fillStyle = `rgba(0, 0, 0, ${opacity})`;
  for (let y = 0; y < height; y += 4) {
    ctx.fillRect(0, y, width, 2);
  }
  ctx.restore();
}

// ─── PIXEL GRID ──────────────────────────────────────────
export function drawPixelGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opacity = 0.05
) {
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${opacity})`;
  ctx.lineWidth = 0.5;
  const gridSize = 20;
  for (let x = 0; x < width; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();
}

// ─── PERSPECTIVE GRID (Y2K / WipEout style) ─────────────
export function drawPerspectiveGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: Palette,
  time: number,
  bassEnergy: number
) {
  ctx.save();
  const horizon = height * 0.45;
  const vanishX = width / 2;
  const gridLines = 20;
  const scrollSpeed = time * 0.001;
  const pulse = 1 + bassEnergy * 0.3;

  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.12 + bassEnergy * 0.08;

  // Horizontal lines receding toward horizon
  for (let i = 0; i < gridLines; i++) {
    const t = ((i / gridLines) + scrollSpeed * 0.3) % 1;
    const y = horizon + (height - horizon) * Math.pow(t, 1.5) * pulse;
    if (y > height) continue;
    const perspectiveScale = (y - horizon) / (height - horizon);
    const leftX = vanishX - (width * 0.8 * perspectiveScale);
    const rightX = vanishX + (width * 0.8 * perspectiveScale);
    ctx.globalAlpha = (0.05 + perspectiveScale * 0.15) * (0.8 + bassEnergy * 0.4);
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.lineTo(rightX, y);
    ctx.stroke();
  }

  // Vertical lines converging at vanishing point
  const vertLines = 16;
  ctx.globalAlpha = 0.08 + bassEnergy * 0.06;
  for (let i = 0; i < vertLines; i++) {
    const spread = (i / (vertLines - 1)) * 2 - 1; // -1 to 1
    const bottomX = vanishX + spread * width * 0.8;
    ctx.beginPath();
    ctx.moveTo(vanishX, horizon);
    ctx.lineTo(bottomX, height);
    ctx.stroke();
  }

  ctx.restore();
}

// ─── STAR FIELD (pixel squares drifting up) ──────────────
export interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  opacity: number;
}

export function createStarField(width: number, height: number, count = 80): Star[] {
  return Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    size: Math.random() < 0.3 ? 2 : 1,
    speed: 0.2 + Math.random() * 0.5,
    opacity: 0.2 + Math.random() * 0.5,
  }));
}

export function updateStarField(stars: Star[], width: number, height: number, bassEnergy = 0) {
  for (const star of stars) {
    star.y -= star.speed * (1 + bassEnergy * 2);
    if (star.y < 0) {
      star.y = height;
      star.x = Math.random() * width;
    }
  }
}

export function drawStarField(
  ctx: CanvasRenderingContext2D,
  stars: Star[],
  palette: Palette,
  bassEnergy = 0
) {
  ctx.save();
  for (const star of stars) {
    ctx.globalAlpha = star.opacity + bassEnergy * 0.3;
    ctx.fillStyle = palette.primary;
    const sz = star.size + (bassEnergy > 0.5 ? 1 : 0);
    ctx.fillRect(Math.floor(star.x), Math.floor(star.y), sz, sz);
  }
  ctx.restore();
}

// ─── GLITCH EFFECT ───────────────────────────────────────
export function drawGlitch(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  intensity = 0.3
) {
  if (Math.random() > intensity) return;
  const sliceHeight = 2 + Math.random() * 20;
  const y = Math.random() * height;
  const offset = (Math.random() - 0.5) * 10;
  try {
    const imageData = ctx.getImageData(0, Math.max(0, y), width, Math.min(sliceHeight, height - y));
    ctx.putImageData(imageData, offset, y);
  } catch {}
}

// ─── RGB CHANNEL SPLIT (Y2K Glitch) ─────────────────────
export function drawRGBSplit(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  offset = 3
) {
  try {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const copy = new Uint8ClampedArray(data);

    for (let i = 0; i < data.length; i += 4) {
      const pixel = i / 4;
      const x = pixel % width;
      // Shift red channel left
      const redSource = ((x + offset) % width + Math.floor(pixel / width) * width) * 4;
      if (redSource < copy.length) data[i] = copy[redSource];
      // Shift blue channel right
      const blueSource = ((x - offset + width) % width + Math.floor(pixel / width) * width) * 4;
      if (blueSource + 2 < copy.length) data[i + 2] = copy[blueSource + 2];
    }

    ctx.putImageData(imageData, 0, 0);
  } catch {}
}

// ─── BEAT PARTICLES (osu! Kiai-style) ────────────────────
export interface BeatParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  type: 'star' | 'circle' | 'square' | 'ring';
  rotation: number;
  rotSpeed: number;
}

export function spawnBeatParticles(
  particles: BeatParticle[],
  x: number,
  y: number,
  count: number,
  palette: Palette,
  spread = 8
) {
  const colors = [palette.primary, palette.secondary, palette.glow, palette.accent];
  const types: BeatParticle['type'][] = ['star', 'circle', 'square', 'ring'];
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * spread;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 2 + Math.random() * 6,
      life: 1,
      maxLife: 0.5 + Math.random() * 1,
      color: colors[Math.floor(Math.random() * colors.length)],
      type: types[Math.floor(Math.random() * types.length)],
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.2,
    });
  }
}

export function spawnEdgeParticles(
  particles: BeatParticle[],
  width: number,
  height: number,
  count: number,
  palette: Palette
) {
  const colors = [palette.primary, palette.secondary, palette.glow];
  for (let i = 0; i < count; i++) {
    const side = Math.floor(Math.random() * 4);
    let x = 0, y = 0, vx = 0, vy = 0;
    switch (side) {
      case 0: x = Math.random() * width; y = 0; vx = (Math.random() - 0.5) * 3; vy = 1 + Math.random() * 3; break;
      case 1: x = Math.random() * width; y = height; vx = (Math.random() - 0.5) * 3; vy = -(1 + Math.random() * 3); break;
      case 2: x = 0; y = Math.random() * height; vx = 1 + Math.random() * 3; vy = (Math.random() - 0.5) * 3; break;
      case 3: x = width; y = Math.random() * height; vx = -(1 + Math.random() * 3); vy = (Math.random() - 0.5) * 3; break;
    }
    particles.push({
      x, y, vx, vy,
      size: 1 + Math.random() * 3,
      life: 1,
      maxLife: 0.8 + Math.random() * 0.8,
      color: colors[Math.floor(Math.random() * colors.length)],
      type: 'star',
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.15,
    });
  }
}

export function updateParticles(particles: BeatParticle[], dt: number) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.98;
    p.vy *= 0.98;
    p.life -= dt / p.maxLife;
    p.rotation += p.rotSpeed;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }
}

export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: BeatParticle[]
) {
  ctx.save();
  // Additive blending for osu! glow feel
  ctx.globalCompositeOperation = 'lighter';

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life) * 0.8;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 1.5;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    switch (p.type) {
      case 'circle':
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'square':
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        break;

      case 'ring':
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
        break;

      case 'star':
        drawStarShape(ctx, 0, 0, p.size, 5);
        ctx.fill();
        break;
    }

    ctx.restore();
  }

  ctx.restore();
}

function drawStarShape(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, points: number) {
  const outerR = size;
  const innerR = size * 0.4;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// ─── osu!-STYLE APPROACH CIRCLES ─────────────────────────
export interface ApproachCircle {
  x: number;
  y: number;
  startTime: number;
  duration: number;
  color: string;
  maxScale: number;
}

export function spawnApproachCircle(
  circles: ApproachCircle[],
  width: number,
  height: number,
  palette: Palette,
  duration = 800
) {
  const padding = Math.min(width, height) * 0.2;
  circles.push({
    x: padding + Math.random() * (width - padding * 2),
    y: padding + Math.random() * (height - padding * 2),
    startTime: performance.now(),
    duration,
    color: [palette.primary, palette.secondary, palette.glow][Math.floor(Math.random() * 3)],
    maxScale: 2.5 + Math.random() * 1.5,
  });
}

export function drawApproachCircles(
  ctx: CanvasRenderingContext2D,
  circles: ApproachCircle[],
  now: number
) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let i = circles.length - 1; i >= 0; i--) {
    const c = circles[i];
    const elapsed = now - c.startTime;
    const progress = elapsed / c.duration;

    if (progress > 1.3) {
      circles.splice(i, 1);
      continue;
    }

    const baseR = 30;

    if (progress <= 1) {
      // Shrinking approach circle
      const scale = c.maxScale - (c.maxScale - 1) * progress;
      ctx.beginPath();
      ctx.arc(c.x, c.y, baseR * scale, 0, Math.PI * 2);
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.4 + progress * 0.4;
      ctx.stroke();
    }

    if (progress > 0.9) {
      // Hit explosion: scale up and fade
      const hitProgress = (progress - 0.9) / 0.4;
      const explodeScale = 1 + hitProgress * 0.8;
      const explodeAlpha = 1 - hitProgress;
      ctx.beginPath();
      ctx.arc(c.x, c.y, baseR * explodeScale, 0, Math.PI * 2);
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, explodeAlpha * 0.7);
      ctx.stroke();

      // Inner glow flash
      ctx.beginPath();
      ctx.arc(c.x, c.y, baseR * explodeScale * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = c.color;
      ctx.globalAlpha = Math.max(0, explodeAlpha * 0.3);
      ctx.fill();
    }
  }

  ctx.restore();
}

// ─── CURSOR TRAIL ────────────────────────────────────────
export interface CursorTrailPoint {
  x: number;
  y: number;
  time: number;
}

export function drawCursorTrail(
  ctx: CanvasRenderingContext2D,
  trail: CursorTrailPoint[],
  palette: Palette,
  now: number,
  maxAge = 500
) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < trail.length; i++) {
    const p = trail[i];
    const age = now - p.time;
    if (age > maxAge) continue;

    const life = 1 - age / maxAge;
    const size = 4 + life * 8;

    // Glow
    const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(1, size * 2));
    gradient.addColorStop(0, palette.glow);
    gradient.addColorStop(1, 'transparent');
    ctx.globalAlpha = life * 0.3;
    ctx.fillStyle = gradient;
    ctx.fillRect(p.x - size * 2, p.y - size * 2, size * 4, size * 4);

    // Core dot
    ctx.globalAlpha = life * 0.8;
    ctx.fillStyle = palette.primary;
    ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
  }

  ctx.restore();
}

// ─── BEAT FLASH (full screen pulse) ──────────────────────
export function drawBeatFlash(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: Palette,
  intensity: number
) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = palette.glow;
  ctx.globalAlpha = intensity * 0.08;
  ctx.fillRect(0, 0, width, height);

  // Vignette-style edge glow
  const gradient = ctx.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.2,
    width / 2, height / 2, Math.max(width, height) * 0.7
  );
  gradient.addColorStop(0, 'transparent');
  gradient.addColorStop(1, palette.accent);
  ctx.fillStyle = gradient;
  ctx.globalAlpha = intensity * 0.15;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}

// ─── Y2K VECTOR SHAPES (decorative) ─────────────────────
export interface FloatingShape {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  rotSpeed: number;
  type: 'atom' | '4star' | 'diamond' | 'ring' | 'cross';
  opacity: number;
}

export function createFloatingShapes(width: number, height: number, count = 12): FloatingShape[] {
  const types: FloatingShape['type'][] = ['atom', '4star', 'diamond', 'ring', 'cross'];
  return Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 0.3,
    vy: (Math.random() - 0.5) * 0.3,
    size: 15 + Math.random() * 30,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.005,
    type: types[Math.floor(Math.random() * types.length)],
    opacity: 0.04 + Math.random() * 0.06,
  }));
}

export function updateFloatingShapes(shapes: FloatingShape[], width: number, height: number) {
  for (const s of shapes) {
    s.x += s.vx;
    s.y += s.vy;
    s.rotation += s.rotSpeed;
    if (s.x < -50) s.x = width + 50;
    if (s.x > width + 50) s.x = -50;
    if (s.y < -50) s.y = height + 50;
    if (s.y > height + 50) s.y = -50;
  }
}

export function drawFloatingShapes(
  ctx: CanvasRenderingContext2D,
  shapes: FloatingShape[],
  palette: Palette,
  bassEnergy = 0
) {
  ctx.save();
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 1;

  for (const s of shapes) {
    ctx.globalAlpha = s.opacity + bassEnergy * 0.04;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rotation);

    const sz = s.size * (1 + bassEnergy * 0.2);

    switch (s.type) {
      case 'atom':
        // Orbital ellipses like an atom
        ctx.strokeStyle = palette.primary;
        for (let i = 0; i < 3; i++) {
          ctx.save();
          ctx.rotate((i / 3) * Math.PI);
          ctx.beginPath();
          ctx.ellipse(0, 0, sz, sz * 0.35, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = palette.primary;
        ctx.beginPath();
        ctx.arc(0, 0, 2, 0, Math.PI * 2);
        ctx.fill();
        break;

      case '4star':
        // 4-pointed star burst
        ctx.fillStyle = palette.secondary;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? sz : sz * 0.2;
          const angle = (i / 8) * Math.PI * 2;
          const px = Math.cos(angle) * r;
          const py = Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        break;

      case 'diamond':
        ctx.strokeStyle = palette.accent;
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.6, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.6, 0);
        ctx.closePath();
        ctx.stroke();
        break;

      case 'ring':
        ctx.strokeStyle = palette.glow;
        ctx.beginPath();
        ctx.arc(0, 0, sz, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.6, 0, Math.PI * 2);
        ctx.stroke();
        break;

      case 'cross':
        ctx.strokeStyle = palette.secondary;
        ctx.beginPath();
        ctx.moveTo(-sz, 0);
        ctx.lineTo(sz, 0);
        ctx.moveTo(0, -sz);
        ctx.lineTo(0, sz);
        ctx.stroke();
        break;
    }

    ctx.restore();
  }

  ctx.restore();
}

// ─── CORNER BRACKETS (Camera viewfinder style) ──────────
export function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: Palette,
  inset = 20,
  bracketSize = 30
) {
  ctx.save();
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.25;

  // TL
  ctx.beginPath();
  ctx.moveTo(inset, inset + bracketSize);
  ctx.lineTo(inset, inset);
  ctx.lineTo(inset + bracketSize, inset);
  ctx.stroke();
  // TR
  ctx.beginPath();
  ctx.moveTo(width - inset - bracketSize, inset);
  ctx.lineTo(width - inset, inset);
  ctx.lineTo(width - inset, inset + bracketSize);
  ctx.stroke();
  // BL
  ctx.beginPath();
  ctx.moveTo(inset, height - inset - bracketSize);
  ctx.lineTo(inset, height - inset);
  ctx.lineTo(inset + bracketSize, height - inset);
  ctx.stroke();
  // BR
  ctx.beginPath();
  ctx.moveTo(width - inset - bracketSize, height - inset);
  ctx.lineTo(width - inset, height - inset);
  ctx.lineTo(width - inset, height - inset - bracketSize);
  ctx.stroke();

  ctx.restore();
}

// ─── DATA READOUTS ───────────────────────────────────────
export function drawDataReadouts(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: Palette,
  extras?: Record<string, string>
) {
  ctx.save();
  ctx.font = '10px "Share Tech Mono", monospace';
  ctx.fillStyle = palette.secondary;
  ctx.globalAlpha = 0.5;

  const now = new Date();
  const timeStr = now.toTimeString().slice(0, 8);
  const frameCount = Math.floor(performance.now() / 16.67);

  const topLeft = `SYS.LOAD: ${(47 + Math.sin(Date.now() / 2000) * 12).toFixed(0)}%`;
  const topRight = `Y2K.ENGINE.v2.0`;
  const bottomLeft = `FRM: ${String(frameCount % 10000).padStart(5, '0')}`;
  const bottomRight = `T: ${timeStr}`;

  ctx.textAlign = 'left';
  ctx.fillText(topLeft, 28, 38);
  ctx.textAlign = 'right';
  ctx.fillText(topRight, width - 28, 38);
  ctx.textAlign = 'left';
  ctx.fillText(bottomLeft, 28, height - 28);
  ctx.textAlign = 'right';
  ctx.fillText(bottomRight, width - 28, height - 28);

  if (extras) {
    let yOffset = 54;
    ctx.textAlign = 'left';
    for (const [key, value] of Object.entries(extras)) {
      ctx.fillText(`${key}: ${value}`, 28, yOffset);
      yOffset += 14;
    }
  }

  ctx.restore();
}

// ─── CLICK EXPLOSIONS (massive shockwave) ───────────────
export interface ClickExplosion {
  x: number;
  y: number;
  life: number;
  rings: { radius: number; maxRadius: number; width: number; color: string }[];
  particles: { angle: number; speed: number; dist: number; size: number; color: string }[];
}

export function spawnClickExplosion(
  explosions: ClickExplosion[],
  x: number,
  y: number,
  palette: Palette,
  sizeMultiplier = 1
) {
  const colors = [palette.primary, palette.secondary, palette.glow, palette.accent, '#ffffff'];
  const ringCount = 4;
  const rings = Array.from({ length: ringCount }, (_, i) => ({
    radius: 0,
    maxRadius: (120 + i * 80) * sizeMultiplier,
    width: 3 - i * 0.5,
    color: colors[i % colors.length],
  }));

  const particleCount = 50;
  const particles = Array.from({ length: particleCount }, () => ({
    angle: Math.random() * Math.PI * 2,
    speed: 3 + Math.random() * 12 * sizeMultiplier,
    dist: 0,
    size: 1 + Math.random() * 5,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  explosions.push({ x, y, life: 1, rings, particles });
}

export function updateClickExplosions(explosions: ClickExplosion[], dt: number) {
  for (let i = explosions.length - 1; i >= 0; i--) {
    const exp = explosions[i];
    exp.life -= dt * 1.2;

    for (const ring of exp.rings) {
      ring.radius += (ring.maxRadius - ring.radius) * 0.08;
    }
    for (const p of exp.particles) {
      p.dist += p.speed;
      p.speed *= 0.96;
    }

    if (exp.life <= 0) explosions.splice(i, 1);
  }
}

export function drawClickExplosion(
  ctx: CanvasRenderingContext2D,
  explosions: ClickExplosion[],
  palette: Palette
) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const exp of explosions) {
    const fade = Math.max(0, exp.life);

    // Shockwave rings
    for (const ring of exp.rings) {
      ctx.beginPath();
      ctx.arc(exp.x, exp.y, ring.radius, 0, Math.PI * 2);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(0.5, ring.width * fade);
      ctx.globalAlpha = fade * 0.6;
      ctx.stroke();
    }

    // Central flash
    if (exp.life > 0.6) {
      const flashAlpha = (exp.life - 0.6) / 0.4;
      const flashR = 40 * (1 - flashAlpha) + 10;
      const flashGrad = ctx.createRadialGradient(exp.x, exp.y, 0, exp.x, exp.y, flashR);
      flashGrad.addColorStop(0, '#ffffff');
      flashGrad.addColorStop(0.5, palette.primary);
      flashGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = flashGrad;
      ctx.globalAlpha = flashAlpha * 0.8;
      ctx.beginPath();
      ctx.arc(exp.x, exp.y, flashR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Explosion particles (streaks)
    for (const p of exp.particles) {
      const px = exp.x + Math.cos(p.angle) * p.dist;
      const py = exp.y + Math.sin(p.angle) * p.dist;
      const tailX = exp.x + Math.cos(p.angle) * (p.dist - p.speed * 3);
      const tailY = exp.y + Math.sin(p.angle) * (p.dist - p.speed * 3);

      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(px, py);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size * fade;
      ctx.globalAlpha = fade * 0.7;
      ctx.stroke();

      // Dot at head
      ctx.fillStyle = p.color;
      ctx.globalAlpha = fade * 0.9;
      ctx.fillRect(px - p.size * fade / 2, py - p.size * fade / 2, p.size * fade, p.size * fade);
    }
  }

  ctx.restore();
}

// ─── WATERMARK ───────────────────────────────────────────
export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  ctx.save();
  ctx.font = '10px "Share Tech Mono", monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.textAlign = 'right';
  ctx.fillText('@haynes2va', width - 28, height - 56);
  ctx.font = '8px "Share Tech Mono", monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.fillText('BLOKBLOK STUDIO', width - 28, height - 44);
  ctx.restore();
}
