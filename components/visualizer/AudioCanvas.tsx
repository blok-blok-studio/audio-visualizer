'use client';

import { useRef, useEffect, useCallback } from 'react';
import { Palette } from '@/lib/colors';
import { AudioEngine } from '@/lib/audio';
import {
  drawScanlines,
  drawPixelGrid,
  drawPerspectiveGrid,
  drawStarField,
  drawDataReadouts,
  drawWatermark,
  drawBeatFlash,
  drawCornerBrackets,
  drawRGBSplit,
  createStarField,
  updateStarField,
  drawParticles,
  updateParticles,
  spawnBeatParticles,
  spawnEdgeParticles,
  drawApproachCircles,
  spawnApproachCircle,
  drawCursorTrail,
  drawFloatingShapes,
  createFloatingShapes,
  updateFloatingShapes,
  drawClickExplosion,
  spawnClickExplosion,
  updateClickExplosions,
  Star,
  BeatParticle,
  ApproachCircle,
  CursorTrailPoint,
  FloatingShape,
  ClickExplosion,
} from '@/lib/effects';
import {
  drawCodePanel, drawTerminalPanel,
  createCodeVisualState, CodeVisualState,
} from '@/lib/codeVisuals';
import { drawBars } from './BarMode';
import { drawWaveform } from './WaveMode';
import { drawRadial } from './RadialMode';
import { drawMatrix } from './MatrixMode';
import { drawSpiral } from './SpiralMode';

export type VisualizerMode = 'bars' | 'waveform' | 'radial' | 'matrix' | 'spiral';

export interface EffectParams {
  particleCount: number;
  particleSpread: number;
  glowIntensity: number;
  gridOpacity: number;
  starCount: number;
  beatSensitivity: number;
  trailLength: number;
  shapeCount: number;
  explosionSize: number;
  scanlineOpacity: number;
  showCode: number; // 0 = off, 1 = on
}

export const DEFAULT_EFFECT_PARAMS: EffectParams = {
  particleCount: 40,
  particleSpread: 15,
  glowIntensity: 1.0,
  gridOpacity: 0.12,
  starCount: 100,
  beatSensitivity: 0.15,
  trailLength: 500,
  shapeCount: 15,
  explosionSize: 1.0,
  scanlineOpacity: 0.12,
  showCode: 1,
};

interface AudioCanvasProps {
  audioEngine: AudioEngine;
  palette: Palette;
  mode: VisualizerMode;
  overlayText?: string;
  canvasSize: { width: number; height: number };
  showScanlines?: boolean;
  showReadouts?: boolean;
  showWatermark?: boolean;
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
  effectParams?: EffectParams;
}

export default function AudioCanvas({
  audioEngine,
  palette,
  mode,
  overlayText,
  canvasSize,
  showScanlines = true,
  showReadouts = true,
  showWatermark = true,
  canvasRef: externalRef,
  effectParams = DEFAULT_EFFECT_PARAMS,
}: AudioCanvasProps) {
  const internalRef = useRef<HTMLCanvasElement>(null);
  const canvasRefToUse = externalRef || internalRef;
  const animRef = useRef<number>(0);

  // Persistent state
  const starsRef = useRef<Star[]>([]);
  const particlesRef = useRef<BeatParticle[]>([]);
  const codeStateRef = useRef<CodeVisualState>(createCodeVisualState());
  const approachCirclesRef = useRef<ApproachCircle[]>([]);
  const cursorTrailRef = useRef<CursorTrailPoint[]>([]);
  const shapesRef = useRef<FloatingShape[]>([]);
  const explosionsRef = useRef<ClickExplosion[]>([]);
  const mouseRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const prevBassRef = useRef<number>(0);
  const beatFlashRef = useRef<number>(0);
  const lastBeatTimeRef = useRef<number>(0);
  const canvasRectRef = useRef<DOMRect | null>(null);
  const effectParamsRef = useRef(effectParams);
  const liveSizeRef = useRef({ width: canvasSize.width, height: canvasSize.height });

  // Keep effectParams ref up to date
  useEffect(() => {
    effectParamsRef.current = effectParams;
  }, [effectParams]);

  // Mouse tracking
  useEffect(() => {
    const canvas = canvasRefToUse.current;
    if (!canvas) return;

    const updateRect = () => {
      canvasRectRef.current = canvas.getBoundingClientRect();
    };
    updateRect();

    const toCanvasCoords = (e: MouseEvent) => {
      const rect = canvasRectRef.current;
      if (!rect) return null;
      const sz = liveSizeRef.current;
      return {
        x: (e.clientX - rect.left) * (sz.width / rect.width),
        y: (e.clientY - rect.top) * (sz.height / rect.height),
      };
    };

    const handleMouseMove = (e: MouseEvent) => {
      const pos = toCanvasCoords(e);
      if (!pos) return;
      mouseRef.current = { ...pos, active: true };
      cursorTrailRef.current.push({ ...pos, time: performance.now() });
      if (cursorTrailRef.current.length > 80) cursorTrailRef.current.shift();
    };

    const handleMouseLeave = () => { mouseRef.current.active = false; };

    const handleClick = (e: MouseEvent) => {
      const pos = toCanvasCoords(e);
      if (!pos) return;
      const ep = effectParamsRef.current;
      // BIG explosion
      spawnClickExplosion(explosionsRef.current, pos.x, pos.y, palette, ep.explosionSize);
      spawnBeatParticles(particlesRef.current, pos.x, pos.y, ep.particleCount, palette, ep.particleSpread);
      // Shockwave approach circle
      approachCirclesRef.current.push({
        x: pos.x, y: pos.y,
        startTime: performance.now(),
        duration: 600,
        color: palette.primary,
        maxScale: 4,
      });
      beatFlashRef.current = Math.min(beatFlashRef.current + 0.5, 1);
    };

    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseleave', handleMouseLeave);
    canvas.addEventListener('click', handleClick);
    window.addEventListener('resize', updateRect);

    return () => {
      canvas.removeEventListener('mousemove', handleMouseMove);
      canvas.removeEventListener('mouseleave', handleMouseLeave);
      canvas.removeEventListener('click', handleClick);
      window.removeEventListener('resize', updateRect);
    };
  }, [canvasRefToUse, canvasSize, palette]);

  const draw = useCallback((timestamp: number) => {
    const canvas = canvasRefToUse.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Use actual element size for full-bleed rendering
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) {
      animRef.current = requestAnimationFrame(draw);
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.floor(rect.width * dpr);
    const height = Math.floor(rect.height * dpr);
    canvas.width = width;
    canvas.height = height;
    liveSizeRef.current = { width, height };
    canvasRectRef.current = rect;
    const ep = effectParamsRef.current;

    const dt = 1 / 60;
    const now = performance.now();

    const freqData = audioEngine.frequencyData;
    const timeData = audioEngine.timeData;

    // Bass energy
    let bassEnergy = 0;
    for (let i = 0; i < 8; i++) bassEnergy += freqData[i];
    bassEnergy /= (8 * 255);

    // Beat detection
    const isBeat = bassEnergy > prevBassRef.current + ep.beatSensitivity && bassEnergy > 0.3;
    prevBassRef.current = bassEnergy * 0.8 + prevBassRef.current * 0.2;

    if (isBeat && now - lastBeatTimeRef.current > 200) {
      lastBeatTimeRef.current = now;
      beatFlashRef.current = 1;
      spawnApproachCircle(approachCirclesRef.current, width, height, palette);
      if (bassEnergy > 0.5) {
        spawnEdgeParticles(particlesRef.current, width, height, 12, palette);
      }
      spawnBeatParticles(
        particlesRef.current,
        width / 2 + (Math.random() - 0.5) * width * 0.4,
        height / 2 + (Math.random() - 0.5) * height * 0.4,
        Math.floor(ep.particleCount * 0.3),
        palette,
        5 + bassEnergy * 8
      );
    }

    beatFlashRef.current *= 0.92;

    // ─── DRAW LAYERS ─────────────────────────────────

    // 1. Background
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);

    // 2. Perspective grid
    drawPerspectiveGrid(ctx, width, height, palette, now, bassEnergy);

    // 3. Stars
    if (starsRef.current.length === 0) starsRef.current = createStarField(width, height, ep.starCount);
    updateStarField(starsRef.current, width, height, bassEnergy);
    drawStarField(ctx, starsRef.current, palette, bassEnergy);

    // 4. Floating shapes
    if (shapesRef.current.length === 0) shapesRef.current = createFloatingShapes(width, height, ep.shapeCount);
    updateFloatingShapes(shapesRef.current, width, height);
    drawFloatingShapes(ctx, shapesRef.current, palette, bassEnergy);

    // 5. Pixel grid
    drawPixelGrid(ctx, width, height, 0.03);

    // 6. Visualization
    switch (mode) {
      case 'bars': drawBars(ctx, freqData, width, height, palette); break;
      case 'waveform': drawWaveform(ctx, timeData, width, height, palette); break;
      case 'radial': drawRadial(ctx, freqData, width, height, palette); break;
      case 'matrix': drawMatrix(ctx, freqData, width, height, palette); break;
      case 'spiral': drawSpiral(ctx, freqData, width, height, palette); break;
    }

    // 7. Click explosions (big shockwaves)
    updateClickExplosions(explosionsRef.current, dt);
    drawClickExplosion(ctx, explosionsRef.current, palette);

    // 8. Approach circles
    drawApproachCircles(ctx, approachCirclesRef.current, now);

    // 9. Particles
    updateParticles(particlesRef.current, dt);
    drawParticles(ctx, particlesRef.current);

    // 10. Cursor trail
    if (mouseRef.current.active) {
      const cutoff = now - ep.trailLength;
      while (cursorTrailRef.current.length > 0 && cursorTrailRef.current[0].time < cutoff) {
        cursorTrailRef.current.shift();
      }
      drawCursorTrail(ctx, cursorTrailRef.current, palette, now, ep.trailLength);

      if (audioEngine.isPlaying && Math.random() < bassEnergy) {
        spawnBeatParticles(
          particlesRef.current,
          mouseRef.current.x + (Math.random() - 0.5) * 20,
          mouseRef.current.y + (Math.random() - 0.5) * 20,
          1, palette, 2
        );
      }
    }

    // 10.5. Live code panels (behind scanlines but over particles)
    const codeEnabled = ep.showCode > 0.5 && audioEngine.isPlaying;
    drawCodePanel(ctx, codeStateRef.current, width, height, palette, bassEnergy, now, codeEnabled);
    drawTerminalPanel(ctx, codeStateRef.current, width, height, palette, bassEnergy, now, codeEnabled);

    // 11. Beat flash
    drawBeatFlash(ctx, width, height, palette, beatFlashRef.current * ep.glowIntensity);

    // 12. Overlay text
    if (overlayText) {
      ctx.save();
      ctx.font = `bold ${Math.floor(width / 14)}px "Syne", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const scale = 1 + beatFlashRef.current * 0.05;
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      const gradient = ctx.createLinearGradient(0, -40, 0, 40);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.2, palette.primary);
      gradient.addColorStop(0.5, palette.secondary);
      gradient.addColorStop(0.8, palette.accent);
      gradient.addColorStop(1, palette.bg);
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 25 + beatFlashRef.current * 15;
      ctx.fillStyle = gradient;
      ctx.fillText(overlayText.toUpperCase(), 0, 0);
      ctx.restore();
    }

    // 13. Corner brackets
    drawCornerBrackets(ctx, width, height, palette);

    // 14. Scanlines
    if (showScanlines) drawScanlines(ctx, width, height, ep.scanlineOpacity);

    // 15. RGB glitch on strong beats
    if (beatFlashRef.current > 0.5 && bassEnergy > 0.4) {
      drawRGBSplit(ctx, width, height, Math.floor(beatFlashRef.current * 4));
    }

    // 16. Readouts
    if (showReadouts) {
      drawDataReadouts(ctx, width, height, palette, {
        MODE: mode.toUpperCase(),
        FREQ: `${Math.floor(bassEnergy * 440)}Hz`,
        BPM: `${Math.floor(audioEngine.detectBPM())}`,
        BASS: `${(bassEnergy * 100).toFixed(0)}%`,
      });
    }

    // 17. Watermark
    if (showWatermark) drawWatermark(ctx, width, height);

    animRef.current = requestAnimationFrame(draw);
  }, [audioEngine, palette, mode, overlayText, canvasSize, showScanlines, showReadouts, showWatermark, canvasRefToUse]);

  useEffect(() => {
    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [draw]);

  return (
    <canvas
      ref={canvasRefToUse}
      className="absolute inset-0 w-full h-full"
      style={{ cursor: 'none' }}
    />
  );
}
