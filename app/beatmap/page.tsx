'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { PaletteName, palettes, applyPalette, Palette } from '@/lib/colors';
import { AudioEngine } from '@/lib/audio';
import {
  drawScanlines, drawPixelGrid, drawPerspectiveGrid,
  drawStarField, drawWatermark, drawCornerBrackets,
  drawBeatFlash,
  createStarField, updateStarField,
  drawParticles, updateParticles, spawnBeatParticles,
  drawCursorTrail,
  drawClickExplosion, spawnClickExplosion, updateClickExplosions,
  Star, BeatParticle, CursorTrailPoint, ClickExplosion,
} from '@/lib/effects';
import {
  drawCodePanel, drawTerminalPanel,
  createCodeVisualState, CodeVisualState,
} from '@/lib/codeVisuals';
import { drawBars } from '@/components/visualizer/BarMode';
import { drawRadial } from '@/components/visualizer/RadialMode';
import {
  BeatmapState, createBeatmapState, BeatmapGenerator,
  Difficulty, BeatNote,
} from '@/lib/beatmap';
import Button from '@/components/ui/Button';
import ColorPicker from '@/components/ui/ColorPicker';
import Link from 'next/link';

// ─── Distinct instrument colors (high contrast, not from palette) ───
const NOTE_COLORS = {
  kick:   { fill: '#ff2266', stroke: '#ff4488', glow: '#ff2266', text: '#ffffff' },  // Hot pink/red
  snare:  { fill: '#00eeff', stroke: '#44ffff', glow: '#00eeff', text: '#ffffff' },  // Electric cyan
  hihat:  { fill: '#ffcc00', stroke: '#ffdd44', glow: '#ffcc00', text: '#000000' },  // Gold yellow
  melody: { fill: '#aa44ff', stroke: '#cc66ff', glow: '#aa44ff', text: '#ffffff' },  // Purple
};

// ─── Note rendering: notes fly TOWARD center hit zone ───
function drawFlyingNotes(
  ctx: CanvasRenderingContext2D,
  state: BeatmapState,
  width: number,
  height: number,
  palette: Palette,
  now: number
) {
  if (width < 2 || height < 2) return;

  const cx = width / 2;
  const cy = height / 2;
  const hitZoneRadius = Math.min(width, height) * 0.07;

  // Draw hit zone — thick bright ring
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.arc(cx, cy, hitZoneRadius, 0, Math.PI * 2);
  ctx.stroke();
  // Inner ring
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.15;
  ctx.beginPath();
  ctx.arc(cx, cy, hitZoneRadius * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  // Crosshair
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = 1.5;
  const crossSize = hitZoneRadius * 0.4;
  ctx.beginPath();
  ctx.moveTo(cx - crossSize, cy); ctx.lineTo(cx + crossSize, cy);
  ctx.moveTo(cx, cy - crossSize); ctx.lineTo(cx, cy + crossSize);
  ctx.stroke();
  ctx.restore();

  // Draw notes flying inward
  for (const note of state.notes) {
    if (note.missed && now - note.time > state.approachRate + 500) continue;

    const colors = NOTE_COLORS[note.instrument];
    const age = now - note.time;
    const travelProgress = Math.min(age / state.approachRate, 1);

    // ─── Hit explosion ───
    if (note.hit) {
      const hitAge = now - (note.hitTime || now);
      if (hitAge > 500) continue;
      const p = hitAge / 500;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Thick expanding ring
      ctx.beginPath();
      ctx.arc(cx, cy, hitZoneRadius * (1 + p * 2.5), 0, Math.PI * 2);
      ctx.strokeStyle = colors.stroke;
      ctx.lineWidth = 5 * (1 - p);
      ctx.globalAlpha = (1 - p) * 0.9;
      ctx.stroke();
      // Second ring
      ctx.beginPath();
      ctx.arc(cx, cy, hitZoneRadius * (1 + p * 1.5), 0, Math.PI * 2);
      ctx.lineWidth = 3 * (1 - p);
      ctx.globalAlpha = (1 - p) * 0.5;
      ctx.stroke();
      // Judgement text floating up — BIG and bold
      if (note.hitJudgement) {
        const fontSize = Math.floor(width / 28);
        ctx.font = `bold ${fontSize}px "Orbitron", sans-serif`;
        ctx.fillStyle = note.hitJudgement === 300 ? '#ffffff' : note.hitJudgement === 100 ? '#00eeff' : '#ffcc00';
        ctx.textAlign = 'center';
        ctx.globalAlpha = (1 - p);
        ctx.shadowColor = colors.glow;
        ctx.shadowBlur = 15;
        ctx.fillText(`${note.hitJudgement}`, cx, cy - hitZoneRadius - hitAge * 0.2);
      }
      ctx.restore();
      continue;
    }

    // ─── Flying note position ───
    const spawnAngle = Math.atan2(note.y - 0.5, note.x - 0.5);
    const maxDist = Math.max(width, height) * 0.55;
    const dist = maxDist * (1 - travelProgress);
    const nx = cx + Math.cos(spawnAngle) * dist;
    const ny = cy + Math.sin(spawnAngle) * dist;

    const scale = 0.5 + travelProgress * 0.5;
    const r = note.radius * scale;
    const fadeIn = Math.min(travelProgress / 0.12, 1);

    // ─── Miss ───
    if (note.missed) {
      const missAge = now - (note.time + state.approachRate);
      const missFade = 1 - Math.min(missAge / 300, 1);
      if (missFade <= 0) continue;
      ctx.save();
      ctx.globalAlpha = missFade * 0.7;
      ctx.beginPath();
      ctx.arc(nx, ny, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#ff3333';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.font = `bold ${Math.max(12, r * 0.5)}px "Orbitron", sans-serif`;
      ctx.fillStyle = '#ff3333';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✕', nx, ny);
      ctx.restore();
      continue;
    }

    // ─── Trail line to center ───
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(cx, cy);
    ctx.strokeStyle = colors.fill;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = fadeIn * 0.1;
    ctx.stroke();
    ctx.restore();

    // ─── Note outer ring — THICK ───
    ctx.save();
    ctx.beginPath();
    ctx.arc(nx, ny, r, 0, Math.PI * 2);
    // Filled background
    ctx.fillStyle = colors.fill + '18';
    ctx.globalAlpha = fadeIn * (0.3 + travelProgress * 0.5);
    ctx.fill();
    // Thick stroke
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = 4 * scale;
    ctx.globalAlpha = fadeIn * (0.6 + travelProgress * 0.4);
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 8 * scale;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();

    // ─── Inner ring (instrument indicator) ───
    ctx.save();
    ctx.globalAlpha = fadeIn * (0.5 + travelProgress * 0.5);
    ctx.strokeStyle = colors.stroke;
    ctx.fillStyle = colors.fill;
    if (note.instrument === 'kick') {
      // Double ring
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(nx, ny, r * 0.6, 0, Math.PI * 2);
      ctx.stroke();
    } else if (note.instrument === 'snare') {
      // Bold cross
      ctx.lineWidth = 3 * scale;
      const s = r * 0.35;
      ctx.beginPath();
      ctx.moveTo(nx - s, ny); ctx.lineTo(nx + s, ny);
      ctx.moveTo(nx, ny - s); ctx.lineTo(nx, ny + s);
      ctx.stroke();
    } else if (note.instrument === 'hihat') {
      // Triangle dots
      const dotR = 3 * scale;
      for (const [dx, dy] of [[0, -7], [-6, 4], [6, 4]]) {
        ctx.beginPath();
        ctx.arc(nx + dx * scale, ny + dy * scale, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (note.instrument === 'melody') {
      // Diamond
      ctx.lineWidth = 2 * scale;
      const s = r * 0.35;
      ctx.beginPath();
      ctx.moveTo(nx, ny - s); ctx.lineTo(nx + s, ny);
      ctx.lineTo(nx, ny + s); ctx.lineTo(nx - s, ny);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();

    // ─── Glow when close ───
    if (travelProgress > 0.65) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const intensity = (travelProgress - 0.65) / 0.35;
      const glowR = Math.max(1, r * 1.8);
      const glow = ctx.createRadialGradient(nx, ny, 0, nx, ny, glowR);
      glow.addColorStop(0, colors.glow);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.globalAlpha = intensity * 0.5 * fadeIn;
      ctx.beginPath();
      ctx.arc(nx, ny, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // ─── Combo number — bold, high contrast ───
    ctx.save();
    const fontSize = Math.max(12, r * 0.5);
    ctx.font = `bold ${fontSize}px "Orbitron", sans-serif`;
    ctx.fillStyle = colors.text;
    ctx.globalAlpha = fadeIn * (0.7 + travelProgress * 0.3);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 4;
    ctx.fillText(`${note.combo}`, nx, ny);
    ctx.restore();
  }
}

function drawHUD(
  ctx: CanvasRenderingContext2D,
  state: BeatmapState,
  width: number,
  height: number,
  palette: Palette
) {
  ctx.save();
  const scoreFontSize = Math.max(16, Math.floor(width / 30));
  ctx.font = `bold ${scoreFontSize}px "Orbitron", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.primary;
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 15;
  ctx.globalAlpha = 0.9;
  ctx.fillText(String(state.score).padStart(8, '0'), width / 2, scoreFontSize + 15);
  ctx.shadowBlur = 0;

  if (state.combo > 0) {
    const comboScale = 1 + Math.min(state.combo * 0.006, 0.25);
    const comboSize = Math.max(12, Math.floor(width / 45) * comboScale);
    ctx.font = `bold ${comboSize}px "Press Start 2P", monospace`;
    ctx.fillStyle = state.combo > 15 ? palette.glow : palette.primary;
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = state.combo > 15 ? 20 : 6;
    ctx.fillText(`${state.combo}x`, width / 2, height - 40);
    ctx.shadowBlur = 0;
  }

  const totalJudged = state.count300 + state.count100 + state.count50 + state.misses;
  const accuracy = totalJudged > 0
    ? (((state.count300 * 300 + state.count100 * 100 + state.count50 * 50) / (totalJudged * 300)) * 100).toFixed(1)
    : '100.0';
  const statSize = Math.max(9, Math.floor(width / 90));
  ctx.font = `${statSize}px "Share Tech Mono", monospace`;
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.secondary;
  ctx.globalAlpha = 0.6;
  ctx.fillText(`ACC: ${accuracy}%`, 20, 25);
  ctx.fillText(`${state.count300}/${state.count100}/${state.count50}/${state.misses}`, 20, 25 + statSize + 4);
  ctx.fillText(`MAX: ${state.maxCombo}x`, 20, 25 + (statSize + 4) * 2);
  ctx.restore();
}

// ─── Main Component ──────────────────────────────────────

export default function BeatmapPage() {
  const [paletteName, setPaletteName] = useState<PaletteName>('cyber');
  const [audioEngine, setAudioEngine] = useState<AudioEngine | null>(null);
  const [gameState, setGameState] = useState<'idle' | 'playing' | 'results'>('idle');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [showCode, setShowCode] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const animRef = useRef<number>(0);
  const starsRef = useRef<Star[]>([]);
  const particlesRef = useRef<BeatParticle[]>([]);
  const explosionsRef = useRef<ClickExplosion[]>([]);
  const cursorTrailRef = useRef<CursorTrailPoint[]>([]);
  const beatmapRef = useRef<BeatmapState>(createBeatmapState());
  const generatorRef = useRef(new BeatmapGenerator());
  const codeStateRef = useRef<CodeVisualState>(createCodeVisualState());
  const mouseRef = useRef({ x: 0, y: 0, active: false });
  const beatFlashRef = useRef(0);
  const dprRef = useRef(1);

  const palette = palettes[paletteName];

  useEffect(() => {
    const engine = new AudioEngine();
    setAudioEngine(engine);
    return () => engine.destroy();
  }, []);

  useEffect(() => { applyPalette(palette); }, [palette]);

  const startGame = useCallback((source: 'synth' | 'file') => {
    if (!audioEngine) return;
    beatmapRef.current = createBeatmapState(difficulty);
    beatmapRef.current.isPlaying = true;
    beatmapRef.current.startTime = performance.now();
    generatorRef.current.reset();
    generatorRef.current.setDifficulty(difficulty);
    setGameState('playing');
    if (source === 'synth') audioEngine.startSynth();
  }, [audioEngine, difficulty]);

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && audioEngine) {
      try {
        await audioEngine.loadFile(file);
        beatmapRef.current = createBeatmapState(difficulty);
        beatmapRef.current.isPlaying = true;
        beatmapRef.current.startTime = performance.now();
        generatorRef.current.reset();
        generatorRef.current.setDifficulty(difficulty);
        setGameState('playing');
      } catch (err) {
        console.error('Failed to load audio:', err);
      }
    }
  }, [audioEngine, difficulty]);

  const stopGame = useCallback(() => {
    audioEngine?.stop();
    beatmapRef.current.isPlaying = false;
    setGameState('results');
  }, [audioEngine]);

  // Mouse + click
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = dprRef.current;
      mouseRef.current = {
        x: (e.clientX - rect.left) * dpr,
        y: (e.clientY - rect.top) * dpr,
        active: true,
      };
      cursorTrailRef.current.push({ x: mouseRef.current.x, y: mouseRef.current.y, time: performance.now() });
      if (cursorTrailRef.current.length > 60) cursorTrailRef.current.shift();
    };
    const handleMouseLeave = () => { mouseRef.current.active = false; };

    const handleClick = (e: MouseEvent) => {
      if (gameState !== 'playing') return;
      const rect = canvas.getBoundingClientRect();
      const dpr = dprRef.current;
      const w = rect.width * dpr;
      const h = rect.height * dpr;
      const now = performance.now();
      const state = beatmapRef.current;
      const cx = w / 2;
      const cy = h / 2;
      const hitZoneRadius = Math.min(w, h) * 0.06;

      // Check if any note is close to center (within hit zone)
      let bestIndex = -1;
      let bestJudgement: 300 | 100 | 50 = 50;
      let bestProgress = 0;

      const DIFFICULTY_SETTINGS = {
        easy: { hitWindow300: 62, hitWindow100: 116, hitWindow50: 170 },
        normal: { hitWindow300: 50, hitWindow100: 100, hitWindow50: 150 },
        hard: { hitWindow300: 38, hitWindow100: 84, hitWindow50: 130 },
      };
      const settings = DIFFICULTY_SETTINGS[state.difficulty];

      for (let i = 0; i < state.notes.length; i++) {
        const note = state.notes[i];
        if (note.hit || note.missed) continue;

        const age = now - note.time;
        const travelProgress = age / state.approachRate;

        // Note must be close to center (>70% through travel)
        if (travelProgress < 0.6 || travelProgress > 1.3) continue;

        // Position of note
        const spawnAngle = Math.atan2(note.y - 0.5, note.x - 0.5);
        const maxDist = Math.max(w, h) * 0.55;
        const dist = maxDist * (1 - travelProgress);
        const nx = cx + Math.cos(spawnAngle) * dist;
        const ny = cy + Math.sin(spawnAngle) * dist;

        // Check if note is near the hit zone
        const distToCenter = Math.sqrt((nx - cx) ** 2 + (ny - cy) ** 2);
        if (distToCenter > hitZoneRadius * 4) continue;

        // Timing judgement: how close to progress=1.0
        const timeDiff = Math.abs(age - state.approachRate);
        let judgement: 300 | 100 | 50 | null = null;
        if (timeDiff <= settings.hitWindow300) judgement = 300;
        else if (timeDiff <= settings.hitWindow100) judgement = 100;
        else if (timeDiff <= settings.hitWindow50) judgement = 50;

        if (judgement && travelProgress > bestProgress) {
          bestIndex = i;
          bestJudgement = judgement;
          bestProgress = travelProgress;
        }
      }

      if (bestIndex >= 0) {
        const note = state.notes[bestIndex];
        note.hit = true;
        note.hitTime = now;
        note.hitJudgement = bestJudgement;
        state.combo++;
        state.hits++;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        state.score += bestJudgement * (1 + Math.floor(state.combo * 0.1));
        if (bestJudgement === 300) state.count300++;
        else if (bestJudgement === 100) state.count100++;
        else state.count50++;

        beatFlashRef.current = Math.min(beatFlashRef.current + (bestJudgement === 300 ? 0.5 : 0.2), 1);
        spawnClickExplosion(explosionsRef.current, cx, cy, palette, bestJudgement === 300 ? 1.0 : 0.5);
        spawnBeatParticles(particlesRef.current, cx, cy, bestJudgement === 300 ? 25 : 10, palette, 12);
      } else {
        // Click with nothing to hit
        spawnBeatParticles(particlesRef.current, mouseRef.current.x, mouseRef.current.y, 3, palette, 3);
      }
    };

    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseleave', handleMouseLeave);
    canvas.addEventListener('click', handleClick);
    return () => {
      canvas.removeEventListener('mousemove', handleMouseMove);
      canvas.removeEventListener('mouseleave', handleMouseLeave);
      canvas.removeEventListener('click', handleClick);
    };
  }, [gameState, palette, difficulty]);

  // Render loop
  const draw = useCallback((timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !audioEngine) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) { animRef.current = requestAnimationFrame(draw); return; }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    dprRef.current = dpr;
    const width = Math.floor(rect.width * dpr);
    const height = Math.floor(rect.height * dpr);
    canvas.width = width;
    canvas.height = height;

    const now = performance.now();
    const dt = 1 / 60;
    const freqData = audioEngine.frequencyData;

    let bassEnergy = 0;
    for (let i = 0; i < 8; i++) bassEnergy += freqData[i];
    bassEnergy /= (8 * 255);

    beatFlashRef.current *= 0.93;

    // ─── Background ───
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);
    drawPerspectiveGrid(ctx, width, height, palette, now, bassEnergy);
    if (starsRef.current.length === 0) starsRef.current = createStarField(width, height, 80);
    updateStarField(starsRef.current, width, height, bassEnergy);
    drawStarField(ctx, starsRef.current, palette, bassEnergy);
    drawPixelGrid(ctx, width, height, 0.02);

    // ─── Background visualizer ───
    ctx.save();
    ctx.globalAlpha = 0.2;
    drawBars(ctx, freqData, width, height, palette);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.08;
    drawRadial(ctx, freqData, width, height, palette);
    ctx.restore();

    // ─── Beatmap ───
    if (gameState === 'playing') {
      const state = beatmapRef.current;
      const newNotes = generatorRef.current.generateNotes(freqData, now, palette);
      for (const note of newNotes) state.notes.push(note);

      // Clean up
      state.notes = state.notes.filter(n => {
        if (n.missed && now - n.time > state.approachRate + 800) {
          state.combo = 0;
          state.misses++;
          return false;
        }
        if (n.hit && now - (n.hitTime || 0) > 500) return false;
        // Mark missed
        if (!n.hit && !n.missed && now - n.time > state.approachRate + 200) {
          n.missed = true;
        }
        return true;
      });

      drawFlyingNotes(ctx, state, width, height, palette, now);
      drawHUD(ctx, state, width, height, palette);
    }

    // ─── Effects ───
    updateClickExplosions(explosionsRef.current, dt);
    drawClickExplosion(ctx, explosionsRef.current, palette);
    updateParticles(particlesRef.current, dt);
    if (particlesRef.current.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of particlesRef.current) {
        ctx.globalAlpha = Math.max(0, p.life) * 0.8;
        ctx.fillStyle = p.color;
        const sz = p.size * Math.max(0, p.life);
        ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
      }
      ctx.restore();
    }

    // ─── Cursor ───
    if (mouseRef.current.active && gameState === 'playing') {
      const mx = mouseRef.current.x;
      const my = mouseRef.current.y;
      const cutoff = now - 400;
      while (cursorTrailRef.current.length > 0 && cursorTrailRef.current[0].time < cutoff) cursorTrailRef.current.shift();
      drawCursorTrail(ctx, cursorTrailRef.current, palette, now, 400);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = palette.primary;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      const cs = 14;
      ctx.beginPath();
      ctx.moveTo(mx - cs, my); ctx.lineTo(mx - 4, my);
      ctx.moveTo(mx + 4, my); ctx.lineTo(mx + cs, my);
      ctx.moveTo(mx, my - cs); ctx.lineTo(mx, my - 4);
      ctx.moveTo(mx, my + 4); ctx.lineTo(mx, my + cs);
      ctx.stroke();
      ctx.fillStyle = palette.glow;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(mx, my, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // ─── Code panels ───
    const codeEnabled = showCode && audioEngine.isPlaying;
    drawCodePanel(ctx, codeStateRef.current, width, height, palette, bassEnergy, now, codeEnabled);
    drawTerminalPanel(ctx, codeStateRef.current, width, height, palette, bassEnergy, now, codeEnabled);

    // ─── Overlays ───
    drawBeatFlash(ctx, width, height, palette, beatFlashRef.current);
    drawCornerBrackets(ctx, width, height, palette);
    drawScanlines(ctx, width, height, 0.08);
    drawWatermark(ctx, width, height);

    if (gameState === 'playing') {
      ctx.save();
      const bpmSize = Math.max(9, Math.floor(width / 90));
      ctx.font = `${bpmSize}px "Share Tech Mono", monospace`;
      ctx.textAlign = 'right';
      ctx.fillStyle = palette.secondary;
      ctx.globalAlpha = 0.5;
      ctx.fillText(`BPM: ${generatorRef.current.bpm}`, width - 20, 25);
      ctx.fillText(`BASS: ${(bassEnergy * 100).toFixed(0)}%`, width - 20, 25 + bpmSize + 4);
      ctx.restore();
    }

    // ─── Idle screen ───
    if (gameState === 'idle') {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${Math.floor(width / 30)}px "Press Start 2P", monospace`;
      ctx.fillStyle = palette.primary;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 25;
      ctx.globalAlpha = 0.9;
      ctx.fillText('CLAUDE MAP', width / 2, height * 0.35);
      ctx.font = `${Math.floor(width / 60)}px "Share Tech Mono", monospace`;
      ctx.fillStyle = palette.secondary;
      ctx.shadowBlur = 8;
      ctx.globalAlpha = 0.6;
      ctx.fillText('NOTES FLY TOWARD THE CENTER', width / 2, height * 0.45);
      ctx.fillText('CLICK WHEN THEY REACH THE HIT ZONE', width / 2, height * 0.50);
      ctx.restore();
    }

    // ─── Results ───
    if (gameState === 'results') {
      const state = beatmapRef.current;
      const totalJudged = state.count300 + state.count100 + state.count50 + state.misses;
      const accuracy = totalJudged > 0
        ? (((state.count300 * 300 + state.count100 * 100 + state.count50 * 50) / (totalJudged * 300)) * 100).toFixed(1)
        : '100.0';
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = palette.bg + 'cc';
      ctx.fillRect(0, 0, width, height);
      ctx.font = `bold ${Math.floor(width / 35)}px "Press Start 2P", monospace`;
      ctx.fillStyle = palette.primary;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 20;
      ctx.fillText('RESULTS', width / 2, height * 0.22);
      ctx.font = `bold ${Math.floor(width / 20)}px "Orbitron", sans-serif`;
      ctx.fillStyle = palette.glow;
      ctx.shadowBlur = 30;
      ctx.fillText(String(state.score).padStart(8, '0'), width / 2, height * 0.35);
      ctx.shadowBlur = 0;
      ctx.font = `${Math.floor(width / 55)}px "Share Tech Mono", monospace`;
      ctx.fillStyle = palette.secondary;
      [`ACCURACY: ${accuracy}%`, `MAX COMBO: ${state.maxCombo}x`, `300: ${state.count300}  100: ${state.count100}  50: ${state.count50}`, `MISSES: ${state.misses}`].forEach((line, i) => {
        ctx.fillText(line, width / 2, height * 0.46 + i * (height * 0.04));
      });
      const acc = parseFloat(accuracy);
      const grade = acc >= 95 ? 'SS' : acc >= 90 ? 'S' : acc >= 80 ? 'A' : acc >= 70 ? 'B' : acc >= 60 ? 'C' : 'D';
      ctx.font = `bold ${Math.floor(width / 14)}px "Orbitron", sans-serif`;
      ctx.fillStyle = grade === 'SS' || grade === 'S' ? palette.glow : palette.primary;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = grade === 'SS' ? 40 : 15;
      ctx.fillText(grade, width / 2, height * 0.72);
      ctx.restore();
    }

    animRef.current = requestAnimationFrame(draw);
  }, [audioEngine, palette, gameState, showCode]);

  useEffect(() => {
    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [draw]);

  if (!audioEngine) return null;

  return (
    <div className="relative h-full flex flex-col">
      <div className="relative z-10 flex items-center gap-3 p-3 border-b border-accent/20 bg-surface/80 backdrop-blur-sm flex-wrap">
        <Link href="/" className="font-[family-name:var(--font-pixel)] text-[9px] text-muted hover:text-primary tracking-y2k-wide mr-1 transition-colors">
          ← VIS
        </Link>
        <div className="font-[family-name:var(--font-pixel)] text-[9px] text-primary tracking-y2k-wide mr-2">
          CLAUDE<span className="text-muted">.MAP</span>
        </div>

        <div className="w-px h-6 bg-accent/20" />
        <ColorPicker active={paletteName} onChange={setPaletteName} />

        <div className="w-px h-6 bg-accent/20" />
        <Button size="sm" variant="ghost" active={showCode} onClick={() => setShowCode(!showCode)}>
          {'</>'}
        </Button>

        <div className="flex-1" />

        {gameState === 'idle' && (
          <div className="flex gap-1 items-center">
            {(['easy', 'normal', 'hard'] as Difficulty[]).map(d => (
              <Button key={d} size="sm" variant="ghost" active={difficulty === d} onClick={() => setDifficulty(d)}>
                {d.toUpperCase()}
              </Button>
            ))}
            <div className="w-px h-6 bg-accent/20 mx-1" />
            <Button size="sm" onClick={() => startGame('synth')}>▶ SYNTH</Button>
            <Button size="sm" variant="accent" onClick={() => fileInputRef.current?.click()}>↑ UPLOAD</Button>
            <input ref={fileInputRef} type="file" accept="audio/*" className="hidden" onChange={handleFileUpload} />
          </div>
        )}

        {gameState === 'playing' && (
          <Button size="sm" variant="accent" onClick={stopGame}>■ STOP</Button>
        )}

        {gameState === 'results' && (
          <div className="flex gap-1">
            <Button size="sm" onClick={() => setGameState('idle')}>PLAY AGAIN</Button>
            <Link href="/"><Button size="sm" variant="ghost">← VISUALIZER</Button></Link>
          </div>
        )}
      </div>

      <div className="flex-1 relative overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ cursor: gameState === 'playing' ? 'none' : 'crosshair' }} />
      </div>
    </div>
  );
}
