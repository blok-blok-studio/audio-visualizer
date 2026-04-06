import { Palette } from './colors';

// ─── osu!-accurate timing and difficulty settings ────────

export type Difficulty = 'easy' | 'normal' | 'hard';

const DIFFICULTY_SETTINGS = {
  easy: {
    approachRate: 1440,   // AR3: 1440ms preempt
    hitWindow300: 62,     // OD3: ±62ms for perfect
    hitWindow100: 116,    // ±116ms for good
    hitWindow50: 170,     // ±170ms for ok
    minBeatDivision: 1,   // 1/1 beats only
    maxNotesPerSecond: 3,
    circleRadius: 44,     // large circles
    maxDistanceRatio: 0.15, // notes stay close
  },
  normal: {
    approachRate: 1200,   // AR5
    hitWindow300: 50,     // OD5
    hitWindow100: 100,
    hitWindow50: 150,
    minBeatDivision: 2,   // 1/1 and 1/2 beats
    maxNotesPerSecond: 5,
    circleRadius: 36,
    maxDistanceRatio: 0.22,
  },
  hard: {
    approachRate: 900,    // AR7
    hitWindow300: 38,     // OD7
    hitWindow100: 84,
    hitWindow50: 130,
    minBeatDivision: 4,   // up to 1/4 beats
    maxNotesPerSecond: 8,
    circleRadius: 30,
    maxDistanceRatio: 0.3,
  },
};

// ─── Types ───────────────────────────────────────────────

export interface BeatNote {
  time: number;
  x: number;          // 0-1 normalized
  y: number;
  radius: number;
  color: string;
  hit: boolean;
  missed: boolean;
  hitTime?: number;
  hitJudgement?: 300 | 100 | 50;
  combo: number;
  instrument: 'kick' | 'snare' | 'hihat' | 'melody';
}

export interface BeatmapState {
  notes: BeatNote[];
  score: number;
  combo: number;
  maxCombo: number;
  hits: number;
  misses: number;
  count300: number;
  count100: number;
  count50: number;
  startTime: number;
  isPlaying: boolean;
  difficulty: Difficulty;
  approachRate: number;
}

export function createBeatmapState(difficulty: Difficulty = 'normal'): BeatmapState {
  const settings = DIFFICULTY_SETTINGS[difficulty];
  return {
    notes: [],
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    misses: 0,
    count300: 0,
    count100: 0,
    count50: 0,
    startTime: 0,
    isPlaying: false,
    difficulty,
    approachRate: settings.approachRate,
  };
}

// ─── Frequency band definitions (actual instrument ranges) ───

const BANDS = {
  kick:       { from: 1, to: 6 },      // 20-130Hz: kick drum fundamentals
  snareBody:  { from: 6, to: 24 },      // 130-500Hz: snare body
  snareNoise: { from: 90, to: 250 },    // ~2k-5kHz: snare rattle/crack
  hihat:      { from: 250, to: 500 },   // 5k-16kHz: hi-hat/cymbal
  melody:     { from: 12, to: 80 },     // 250Hz-1.7kHz: vocals/melody
};

// ─── Beat Generator ──────────────────────────────────────

export class BeatmapGenerator {
  // Spectral analysis state
  private prevBins: number[] = [];
  private kickFluxHistory: number[] = [];
  private snareFluxHistory: number[] = [];
  private hihatFluxHistory: number[] = [];
  private melodyFluxHistory: number[] = [];
  private historySize = 50;

  // Peak picking (previous two flux values per band)
  private kickFlux: [number, number, number] = [0, 0, 0];
  private snareFlux: [number, number, number] = [0, 0, 0];
  private hihatFlux: [number, number, number] = [0, 0, 0];
  private melodyFlux: [number, number, number] = [0, 0, 0];

  // Timing
  private lastKickTime = -9999;
  private lastSnareTime = -9999;
  private lastHihatTime = -9999;
  private lastMelodyTime = -9999;
  private lastNoteTime = -9999; // any note

  // BPM tracking
  private kickOnsets: number[] = [];
  private _bpm = 120;
  private _beatInterval = 500;

  // Placement: last note position for flow-based placement
  private lastX = 0.5;
  private lastY = 0.5;
  private placementAngle = 0;
  private noteIndex = 0;

  // Difficulty
  private difficulty: Difficulty = 'normal';

  // Fallback: rhythmic grid when no onsets detected
  private lastGridNoteTime = 0;
  private noOnsetFrames = 0;

  get bpm(): number { return this._bpm; }
  get beatInterval(): number { return this._beatInterval; }

  setDifficulty(d: Difficulty) { this.difficulty = d; }

  generateNotes(
    frequencyData: Uint8Array,
    currentTime: number,
    palette: Palette
  ): BeatNote[] {
    const results: BeatNote[] = [];
    const settings = DIFFICULTY_SETTINGS[this.difficulty];
    const binCount = frequencyData.length;

    // ─── Compute spectral flux per band ───
    const kFlux = this.bandFlux(frequencyData, BANDS.kick, binCount);
    const sBodyFlux = this.bandFlux(frequencyData, BANDS.snareBody, binCount);
    const sNoiseFlux = this.bandFlux(frequencyData, BANDS.snareNoise, binCount);
    const sFlux = sBodyFlux * 0.5 + sNoiseFlux * 0.5;
    const hFlux = this.bandFlux(frequencyData, BANDS.hihat, binCount);
    const mFlux = this.bandFlux(frequencyData, BANDS.melody, binCount);

    // Store current spectrum
    this.prevBins = Array.from(frequencyData).map(v => v / 255);

    // Push to history
    this.pushHistory(this.kickFluxHistory, kFlux);
    this.pushHistory(this.snareFluxHistory, sFlux);
    this.pushHistory(this.hihatFluxHistory, hFlux);
    this.pushHistory(this.melodyFluxHistory, mFlux);

    // Shift peak-picking buffers
    this.kickFlux = [this.kickFlux[1], this.kickFlux[2], kFlux];
    this.snareFlux = [this.snareFlux[1], this.snareFlux[2], sFlux];
    this.hihatFlux = [this.hihatFlux[1], this.hihatFlux[2], hFlux];
    this.melodyFlux = [this.melodyFlux[1], this.melodyFlux[2], mFlux];

    if (this.kickFluxHistory.length < 15) return results;

    // ─── Adaptive thresholds ───
    const kThresh = this.threshold(this.kickFluxHistory, 1.4);
    const sThresh = this.threshold(this.snareFluxHistory, 1.6);
    const hThresh = this.threshold(this.hihatFluxHistory, 2.0);
    const mThresh = this.threshold(this.melodyFluxHistory, 2.2);

    // ─── Enforce max notes per second ───
    const minGlobalInterval = 1000 / settings.maxNotesPerSecond;
    const timeSinceAny = currentTime - this.lastNoteTime;
    if (timeSinceAny < minGlobalInterval) return results;

    // ─── Detect onsets with peak picking ───
    // A peak is when the middle value (previous frame) is higher than both neighbors

    // KICK: the backbone of the beat
    const kickCooldown = Math.max(180, this._beatInterval * 0.4);
    if (this.isPeak(this.kickFlux) && this.kickFlux[1] > kThresh && this.kickFlux[1] > 0.04) {
      if (currentTime - this.lastKickTime > kickCooldown) {
        this.lastKickTime = currentTime;
        this.lastNoteTime = currentTime;
        this.trackKickOnset(currentTime);
        results.push(this.placeNote(currentTime, palette, 'kick', settings));
      }
    }

    // SNARE: typically on 2 and 4, shouldn't overlap kick
    const snareCooldown = Math.max(200, this._beatInterval * 0.35);
    if (this.isPeak(this.snareFlux) && this.snareFlux[1] > sThresh && this.snareFlux[1] > 0.03) {
      if (currentTime - this.lastSnareTime > snareCooldown && currentTime - this.lastKickTime > 60) {
        if (currentTime - this.lastNoteTime >= minGlobalInterval) {
          this.lastSnareTime = currentTime;
          this.lastNoteTime = currentTime;
          results.push(this.placeNote(currentTime, palette, 'snare', settings));
        }
      }
    }

    // HI-HAT: fastest element, but capped by difficulty
    if (settings.minBeatDivision >= 2) { // Only on Normal+ (1/2 beats allowed)
      const hihatCooldown = Math.max(140, this._beatInterval * 0.22);
      if (this.isPeak(this.hihatFlux) && this.hihatFlux[1] > hThresh && this.hihatFlux[1] > 0.02) {
        if (currentTime - this.lastHihatTime > hihatCooldown &&
            currentTime - this.lastKickTime > 50 &&
            currentTime - this.lastSnareTime > 50) {
          if (currentTime - this.lastNoteTime >= minGlobalInterval) {
            this.lastHihatTime = currentTime;
            this.lastNoteTime = currentTime;
            results.push(this.placeNote(currentTime, palette, 'hihat', settings));
          }
        }
      }
    }

    // MELODY: rare, only on strong melodic onsets
    const melodyCooldown = Math.max(400, this._beatInterval * 0.9);
    if (this.isPeak(this.melodyFlux) && this.melodyFlux[1] > mThresh && this.melodyFlux[1] > 0.06) {
      if (currentTime - this.lastMelodyTime > melodyCooldown &&
          currentTime - this.lastKickTime > 100 &&
          currentTime - this.lastSnareTime > 100) {
        if (currentTime - this.lastNoteTime >= minGlobalInterval) {
          this.lastMelodyTime = currentTime;
          this.lastNoteTime = currentTime;
          results.push(this.placeNote(currentTime, palette, 'melody', settings));
        }
      }
    }

    // ─── FALLBACK: rhythmic grid when audio has no clear transients ───
    // (e.g. synth drones, ambient pads, very quiet sections)
    if (results.length > 0) {
      this.noOnsetFrames = 0;
    } else {
      this.noOnsetFrames++;
    }

    // If no onsets for ~1 second and there's audio energy, generate on a beat grid
    const hasEnergy = this.bandEnergy(frequencyData, 0, Math.min(100, binCount)) > 0.05;
    if (this.noOnsetFrames > 60 && hasEnergy && currentTime - this.lastGridNoteTime > this._beatInterval) {
      this.lastGridNoteTime = currentTime;
      this.lastNoteTime = currentTime;
      // Alternate instruments on the grid
      const gridInstruments: ('kick' | 'snare' | 'hihat')[] = ['kick', 'hihat', 'snare', 'hihat'];
      const idx = Math.floor((currentTime - this.lastGridNoteTime) / this._beatInterval) % gridInstruments.length;
      results.push(this.placeNote(currentTime, palette, gridInstruments[idx] || 'kick', settings));
    }

    return results;
  }

  private bandEnergy(data: Uint8Array, from: number, to: number): number {
    let sum = 0;
    const count = to - from;
    if (count <= 0) return 0;
    for (let i = from; i < to; i++) sum += data[i] / 255;
    return sum / count;
  }

  // ─── Spectral flux: sum of squared positive differences ───
  private bandFlux(data: Uint8Array, band: { from: number; to: number }, binCount: number): number {
    const to = Math.min(band.to, binCount);
    const count = to - band.from;
    if (count <= 0) return 0;
    let flux = 0;
    for (let i = band.from; i < to; i++) {
      const curr = data[i] / 255;
      const prev = this.prevBins[i] ?? 0;
      const diff = curr - prev;
      if (diff > 0) flux += diff * diff;
    }
    return Math.sqrt(flux / count);
  }

  // ─── Peak picking: middle value > both neighbors ───
  private isPeak(buf: [number, number, number]): boolean {
    return buf[1] > buf[0] && buf[1] > buf[2];
  }

  // ─── Adaptive threshold: median + C * MAD ───
  private threshold(history: number[], multiplier: number): number {
    const n = history.length;
    if (n < 3) return 0;
    const sorted = [...history].sort((a, b) => a - b);
    const median = sorted[Math.floor(n / 2)];
    const deviations = history.map(v => Math.abs(v - median)).sort((a, b) => a - b);
    const mad = deviations[Math.floor(n / 2)];
    return median + multiplier * mad;
  }

  private pushHistory(h: number[], v: number) {
    h.push(v);
    if (h.length > this.historySize) h.shift();
  }

  // ─── BPM estimation from kick intervals ───
  private trackKickOnset(time: number) {
    this.kickOnsets.push(time);
    if (this.kickOnsets.length > 24) this.kickOnsets.shift();
    if (this.kickOnsets.length < 4) return;

    const intervals: number[] = [];
    for (let i = 1; i < this.kickOnsets.length; i++) {
      const iv = this.kickOnsets[i] - this.kickOnsets[i - 1];
      if (iv > 180 && iv < 2000) intervals.push(iv);
    }
    if (intervals.length < 3) return;

    // Cluster intervals in 25ms buckets, find most common
    const buckets = new Map<number, number[]>();
    for (const iv of intervals) {
      const key = Math.round(iv / 25) * 25;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(iv);
    }
    let best: number[] = [];
    for (const group of buckets.values()) {
      if (group.length > best.length) best = group;
    }
    if (best.length >= 2) {
      const avg = best.reduce((s, v) => s + v, 0) / best.length;
      this._beatInterval = avg;
      this._bpm = Math.max(60, Math.min(200, Math.round(60000 / avg)));
    }
  }

  // ─── Flow-based note placement (osu! style) ───
  // Notes follow smooth curves, distance proportional to time gap
  private placeNote(
    time: number,
    palette: Palette,
    instrument: 'kick' | 'snare' | 'hihat' | 'melody',
    settings: typeof DIFFICULTY_SETTINGS.normal
  ): BeatNote {
    this.noteIndex++;

    const colorMap = {
      kick: palette.primary,
      snare: palette.glow,
      hihat: palette.secondary,
      melody: palette.accent,
    };

    // Distance from last note scales with time gap (time-distance equality)
    const timeSinceLast = time - (this.lastNoteTime - 1); // small offset to not be 0
    const normalizedTime = Math.min(timeSinceLast / 500, 1);
    const dist = normalizedTime * settings.maxDistanceRatio;

    // Smooth angular movement (flow) — not random jumps
    // Small angular change = smooth curves, large = jumps (on emphasis)
    const angleStep = instrument === 'kick'
      ? 0.8 + Math.random() * 0.5   // kicks: moderate turns
      : instrument === 'snare'
      ? 1.2 + Math.random() * 0.8   // snares: wider jumps (emphasis)
      : instrument === 'hihat'
      ? 0.4 + Math.random() * 0.3   // hihats: stay close (streams)
      : 1.5 + Math.random() * 1.0;  // melody: wide placement

    this.placementAngle += angleStep;

    let nx = this.lastX + Math.cos(this.placementAngle) * dist;
    let ny = this.lastY + Math.sin(this.placementAngle) * dist;

    // Keep in playfield with padding
    const pad = 0.1;
    if (nx < pad || nx > 1 - pad) {
      this.placementAngle = Math.PI - this.placementAngle; // bounce angle
      nx = Math.max(pad, Math.min(1 - pad, nx));
    }
    if (ny < pad || ny > 1 - pad) {
      this.placementAngle = -this.placementAngle; // bounce angle
      ny = Math.max(pad, Math.min(1 - pad, ny));
    }

    this.lastX = nx;
    this.lastY = ny;

    return {
      time,
      x: nx,
      y: ny,
      radius: settings.circleRadius,
      color: colorMap[instrument],
      hit: false,
      missed: false,
      combo: this.noteIndex,
      instrument,
    };
  }

  reset() {
    this.prevBins = [];
    this.kickFluxHistory = [];
    this.snareFluxHistory = [];
    this.hihatFluxHistory = [];
    this.melodyFluxHistory = [];
    this.kickFlux = [0, 0, 0];
    this.snareFlux = [0, 0, 0];
    this.hihatFlux = [0, 0, 0];
    this.melodyFlux = [0, 0, 0];
    this.lastKickTime = -9999;
    this.lastSnareTime = -9999;
    this.lastHihatTime = -9999;
    this.lastMelodyTime = -9999;
    this.lastNoteTime = -9999;
    this.kickOnsets = [];
    this._bpm = 120;
    this._beatInterval = 500;
    this.lastX = 0.5;
    this.lastY = 0.5;
    this.placementAngle = 0;
    this.noteIndex = 0;
    this.lastGridNoteTime = 0;
    this.noOnsetFrames = 0;
  }
}

// ─── Hit Detection with osu!-accurate timing windows ─────

export function checkHit(
  state: BeatmapState,
  cx: number,
  cy: number,
  canvasW: number,
  canvasH: number,
  currentTime: number,
): { index: number; judgement: 300 | 100 | 50 } | null {
  const settings = DIFFICULTY_SETTINGS[state.difficulty];
  let bestIndex = -1;
  let bestDist = Infinity;
  let bestJudgement: 300 | 100 | 50 = 50;

  for (let i = 0; i < state.notes.length; i++) {
    const note = state.notes[i];
    if (note.hit || note.missed) continue;

    const nx = note.x * canvasW;
    const ny = note.y * canvasH;
    const dist = Math.sqrt((cx - nx) ** 2 + (cy - ny) ** 2);

    // Spatial check: must be within 2x circle radius
    if (dist > note.radius * 2) continue;

    // Timing check
    const timeDiff = Math.abs(currentTime - note.time);

    let judgement: 300 | 100 | 50 | null = null;
    if (timeDiff <= settings.hitWindow300) judgement = 300;
    else if (timeDiff <= settings.hitWindow100) judgement = 100;
    else if (timeDiff <= settings.hitWindow50) judgement = 50;

    if (judgement !== null && dist < bestDist) {
      bestDist = dist;
      bestIndex = i;
      bestJudgement = judgement;
    }
  }

  if (bestIndex === -1) return null;
  return { index: bestIndex, judgement: bestJudgement };
}

// ─── Drawing ─────────────────────────────────────────────

export function drawBeatmap(
  ctx: CanvasRenderingContext2D,
  state: BeatmapState,
  width: number,
  height: number,
  palette: Palette,
  currentTime: number
) {
  if (width < 2 || height < 2) return;
  const settings = DIFFICULTY_SETTINGS[state.difficulty];
  const now = currentTime;

  // Draw notes in reverse order so earliest note renders on top
  for (let i = state.notes.length - 1; i >= 0; i--) {
    const note = state.notes[i];
    if (note.missed) continue;

    const nx = note.x * width;
    const ny = note.y * height;
    const timeSinceSpawn = now - note.time;

    // ─── Hit explosion ───
    if (note.hit) {
      const hitAge = now - (note.hitTime || now);
      if (hitAge > 400) continue;
      const progress = hitAge / 400;
      const alpha = 1 - progress;
      const scale = 1 + progress * 0.6;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Ring burst
      ctx.beginPath();
      ctx.arc(nx, ny, note.radius * scale, 0, Math.PI * 2);
      ctx.strokeStyle = note.color;
      ctx.lineWidth = 3 * alpha;
      ctx.globalAlpha = alpha * 0.8;
      ctx.stroke();

      // Judgement text
      if (note.hitJudgement) {
        ctx.font = `bold ${note.radius * 0.6}px "Orbitron", sans-serif`;
        ctx.fillStyle = note.hitJudgement === 300 ? '#ffffff' : note.hitJudgement === 100 ? palette.glow : palette.secondary;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = alpha;
        ctx.fillText(`${note.hitJudgement}`, nx, ny - note.radius * scale * 0.8);
      }

      ctx.restore();
      continue;
    }

    // ─── Approach circle (shrinks to hit circle) ───
    const approachProgress = Math.min(timeSinceSpawn / state.approachRate, 1);

    // Fade in during first 1/3 of approach (like real osu!)
    const fadeIn = Math.min(approachProgress / 0.33, 1);

    const approachScale = 3.5 - (3.5 - 1) * approachProgress;

    // Approach ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(nx, ny, note.radius * approachScale, 0, Math.PI * 2);
    ctx.strokeStyle = note.color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = fadeIn * (0.3 + approachProgress * 0.5);
    ctx.stroke();
    ctx.restore();

    // Hit circle body
    ctx.save();
    ctx.globalAlpha = fadeIn * (0.12 + approachProgress * 0.25);
    ctx.beginPath();
    ctx.arc(nx, ny, note.radius, 0, Math.PI * 2);
    ctx.fillStyle = note.color + '20';
    ctx.fill();
    ctx.strokeStyle = note.color;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = fadeIn * (0.4 + approachProgress * 0.6);
    ctx.stroke();
    ctx.restore();

    // Instrument visual indicator
    ctx.save();
    ctx.globalAlpha = fadeIn * (0.25 + approachProgress * 0.4);
    ctx.strokeStyle = note.color;
    ctx.fillStyle = note.color;
    if (note.instrument === 'kick') {
      // Thick inner ring
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(nx, ny, note.radius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    } else if (note.instrument === 'snare') {
      // Cross
      ctx.lineWidth = 1.5;
      const s = note.radius * 0.3;
      ctx.beginPath();
      ctx.moveTo(nx - s, ny); ctx.lineTo(nx + s, ny);
      ctx.moveTo(nx, ny - s); ctx.lineTo(nx, ny + s);
      ctx.stroke();
    } else if (note.instrument === 'hihat') {
      // Three dots
      for (const [dx, dy] of [[0, -5], [-4, 3], [4, 3]]) {
        ctx.beginPath();
        ctx.arc(nx + dx, ny + dy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Glow when almost time to hit
    if (approachProgress > 0.7) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const intensity = (approachProgress - 0.7) / 0.3;
      const r = Math.max(1, note.radius);
      const glow = ctx.createRadialGradient(nx, ny, 0, nx, ny, r);
      glow.addColorStop(0, note.color);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.globalAlpha = intensity * 0.35 * fadeIn;
      ctx.beginPath();
      ctx.arc(nx, ny, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Combo number
    ctx.save();
    ctx.font = `bold ${Math.max(10, note.radius * 0.4)}px "Orbitron", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = fadeIn * (0.5 + approachProgress * 0.5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${note.combo}`, nx, ny);
    ctx.restore();

    // Miss after approach + window
    if (timeSinceSpawn > state.approachRate + settings.hitWindow50) {
      note.missed = true;
    }
  }

  drawBeatmapHUD(ctx, state, width, height, palette);
}

function drawBeatmapHUD(
  ctx: CanvasRenderingContext2D,
  state: BeatmapState,
  width: number,
  height: number,
  palette: Palette
) {
  ctx.save();

  // Score
  const scoreFontSize = Math.max(16, Math.floor(width / 30));
  ctx.font = `bold ${scoreFontSize}px "Orbitron", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.primary;
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 15;
  ctx.globalAlpha = 0.9;
  ctx.fillText(String(state.score).padStart(8, '0'), width / 2, scoreFontSize + 15);
  ctx.shadowBlur = 0;

  // Combo
  if (state.combo > 0) {
    const comboScale = 1 + Math.min(state.combo * 0.006, 0.25);
    const comboSize = Math.max(12, Math.floor(width / 45) * comboScale);
    ctx.font = `bold ${comboSize}px "Press Start 2P", monospace`;
    ctx.fillStyle = state.combo > 15 ? palette.glow : palette.primary;
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = state.combo > 15 ? 20 : 6;
    ctx.globalAlpha = 0.9;
    ctx.fillText(`${state.combo}x`, width / 2, height - 40);
    ctx.shadowBlur = 0;
  }

  // Accuracy + stats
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
