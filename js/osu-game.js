/**
 * OsuGame — osu!-style rhythm game with hit circles
 */
class OsuGame {
  constructor(engine) {
    this.engine = engine;
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.running = false;
    this.animationId = null;

    // Game state
    this.circles = [];
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hits = 0;
    this.misses = 0;
    this.totalNotes = 0;

    // Settings
    this.bpm = 120;
    this.difficulty = 'normal';
    this.circleRadius = 40;
    this.approachDuration = 1500; // ms for approach circle to shrink
    this.hitWindow = { perfect: 50, great: 100, good: 150, miss: 200 };

    // Timing
    this.lastBeat = 0;
    this.beatInterval = 500;
    this.startTime = 0;

    // Visual
    this.particles = [];
    this.hitTexts = [];

    this._resize();
    window.addEventListener('resize', () => this._resize());

    // Click handler
    this.canvas.addEventListener('click', (e) => this._handleClick(e));
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      this._handleClick(touch);
    });
  }

  _resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width;
    this.canvas.height = rect.height - 100; // account for hud + controls
  }

  start() {
    this.bpm = parseInt(document.getElementById('bpm').value) || 120;
    this.difficulty = document.getElementById('difficulty').value;
    this.beatInterval = (60 / this.bpm) * 1000;

    // Adjust for difficulty
    const diffSettings = {
      easy: { approachDuration: 2000, hitWindow: { perfect: 80, great: 140, good: 200, miss: 260 }, circleRadius: 50 },
      normal: { approachDuration: 1500, hitWindow: { perfect: 50, great: 100, good: 150, miss: 200 }, circleRadius: 40 },
      hard: { approachDuration: 1000, hitWindow: { perfect: 30, great: 70, good: 110, miss: 150 }, circleRadius: 32 }
    };

    const s = diffSettings[this.difficulty];
    this.approachDuration = s.approachDuration;
    this.hitWindow = s.hitWindow;
    this.circleRadius = s.circleRadius;

    // Reset state
    this.circles = [];
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hits = 0;
    this.misses = 0;
    this.totalNotes = 0;
    this.particles = [];
    this.hitTexts = [];
    this.startTime = performance.now();
    this.lastBeat = this.startTime;
    this.running = true;

    this._updateHUD();
    this._loop();
  }

  stop() {
    this.running = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  _loop() {
    if (!this.running) return;
    this.animationId = requestAnimationFrame(() => this._loop());

    const now = performance.now();
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Spawn circles on beat
    if (now - this.lastBeat >= this.beatInterval) {
      this.lastBeat += this.beatInterval;
      this._spawnCircle(now);
    }

    // Clear
    this.ctx.fillStyle = 'rgba(10, 10, 20, 0.4)';
    this.ctx.fillRect(0, 0, w, h);

    // Draw playfield grid (subtle)
    this._drawGrid(w, h);

    // Update and draw circles
    for (let i = this.circles.length - 1; i >= 0; i--) {
      const c = this.circles[i];
      const age = now - c.spawnTime;
      const progress = age / this.approachDuration;

      if (age > this.approachDuration + this.hitWindow.miss) {
        // Missed
        this.combo = 0;
        this.misses++;
        this._addHitText(c.x, c.y, 'Miss', '#ff4466');
        this.circles.splice(i, 1);
        this._updateHUD();
        continue;
      }

      this._drawCircle(c, progress, now);
    }

    // Draw particles
    this._updateParticles(now);

    // Draw hit texts
    this._updateHitTexts(now);
  }

  _spawnCircle(now) {
    const padding = this.circleRadius + 20;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Generate position — avoid edges and try not to overlap recent circles
    let x, y;
    let attempts = 0;
    do {
      x = padding + Math.random() * (w - padding * 2);
      y = padding + Math.random() * (h - padding * 2);
      attempts++;
    } while (attempts < 10 && this.circles.some(c =>
      Math.hypot(c.x - x, c.y - y) < this.circleRadius * 3
    ));

    this.totalNotes++;

    // Color based on beat number
    const colors = ['#ff66aa', '#66bbff', '#aa66ff', '#66ff88', '#ffaa44'];
    const color = colors[this.totalNotes % colors.length];

    this.circles.push({
      x, y, color,
      number: this.totalNotes,
      spawnTime: now,
      hit: false
    });

    // Play a metronome tick
    this.engine.playHitSound(
      this.totalNotes % 4 === 1 ? 1000 : 800,
      'sine',
      0.05
    );
  }

  _drawCircle(c, progress, now) {
    const ctx = this.ctx;
    const r = this.circleRadius;

    // Fade in
    const alpha = Math.min(progress * 3, 1);

    // Approach circle (shrinks from 3x to 1x)
    const approachScale = 1 + (1 - Math.min(progress, 1)) * 2;
    const approachR = r * approachScale;

    // Approach circle
    ctx.globalAlpha = alpha * 0.6;
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, approachR, 0, Math.PI * 2);
    ctx.stroke();

    // Main circle
    ctx.globalAlpha = alpha;

    // Fill
    const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    grad.addColorStop(0, c.color + '40');
    grad.addColorStop(0.7, c.color + '20');
    grad.addColorStop(1, c.color + '00');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Border
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Number
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${r * 0.6}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.number, c.x, c.y);

    ctx.globalAlpha = 1;
  }

  _drawGrid(w, h) {
    this.ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    this.ctx.lineWidth = 1;
    const spacing = 60;
    for (let x = 0; x < w; x += spacing) {
      this.ctx.beginPath();
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, h);
      this.ctx.stroke();
    }
    for (let y = 0; y < h; y += spacing) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(w, y);
      this.ctx.stroke();
    }
  }

  _handleClick(e) {
    if (!this.running) return;

    const rect = this.canvas.getBoundingClientRect();
    const mx = (e.clientX || e.pageX) - rect.left;
    const my = (e.clientY || e.pageY) - rect.top;
    const now = performance.now();

    // Find the closest circle within click range
    let bestIdx = -1;
    let bestDist = Infinity;

    for (let i = 0; i < this.circles.length; i++) {
      const c = this.circles[i];
      const dist = Math.hypot(c.x - mx, c.y - my);
      if (dist < this.circleRadius * 1.5 && dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) return;

    const c = this.circles[bestIdx];
    const age = now - c.spawnTime;
    const timingError = Math.abs(age - this.approachDuration);

    let rating, points, color;

    if (timingError <= this.hitWindow.perfect) {
      rating = 'Perfect!';
      points = 300;
      color = '#66ff88';
    } else if (timingError <= this.hitWindow.great) {
      rating = 'Great!';
      points = 100;
      color = '#66bbff';
    } else if (timingError <= this.hitWindow.good) {
      rating = 'Good';
      points = 50;
      color = '#ffaa44';
    } else {
      rating = 'Bad';
      points = 10;
      color = '#ff8844';
    }

    // Apply combo multiplier
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.hits++;

    const comboMultiplier = 1 + Math.floor(this.combo / 10) * 0.1;
    this.score += Math.round(points * comboMultiplier);

    // Visual feedback
    this._addHitText(c.x, c.y, `${rating} +${Math.round(points * comboMultiplier)}`, color);
    this._spawnParticles(c.x, c.y, c.color);

    // Sound feedback
    this.engine.playDrumHit();

    // Remove circle
    this.circles.splice(bestIdx, 1);
    this._updateHUD();
  }

  _addHitText(x, y, text, color) {
    this.hitTexts.push({
      x, y, text, color,
      spawnTime: performance.now(),
      duration: 800
    });
  }

  _updateHitTexts(now) {
    const ctx = this.ctx;
    for (let i = this.hitTexts.length - 1; i >= 0; i--) {
      const t = this.hitTexts[i];
      const age = now - t.spawnTime;
      if (age > t.duration) {
        this.hitTexts.splice(i, 1);
        continue;
      }

      const progress = age / t.duration;
      ctx.globalAlpha = 1 - progress;
      ctx.fillStyle = t.color;
      ctx.font = `bold ${18 + progress * 8}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText(t.text, t.x, t.y - 30 - progress * 40);
      ctx.globalAlpha = 1;
    }
  }

  _spawnParticles(x, y, color) {
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 2 + Math.random() * 4;
      this.particles.push({
        x, y, color,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.015 + Math.random() * 0.015,
        size: 3 + Math.random() * 4
      });
    }
  }

  _updateParticles(now) {
    const ctx = this.ctx;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.97;
      p.vy *= 0.97;
      p.life -= p.decay;

      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  _updateHUD() {
    document.getElementById('score').textContent = this.score.toLocaleString();
    document.getElementById('combo').textContent = this.combo;
    const total = this.hits + this.misses;
    const acc = total > 0 ? ((this.hits / total) * 100).toFixed(1) : '100.0';
    document.getElementById('accuracy').textContent = acc;
  }
}
