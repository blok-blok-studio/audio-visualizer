/**
 * Visualizer — renders waveform, frequency bars, and circular visualizations
 */
class Visualizer {
  constructor(engine, canvasId) {
    this.engine = engine;
    this.canvas = document.getElementById(canvasId);
    this.canvasCtx = this.canvas.getContext('2d');
    this.mode = 'waveform'; // waveform | frequency | circular
    this.animationId = null;
    this.hue = 0;

    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  _resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width - 32;
    this.canvas.height = rect.height - 80;
  }

  setMode(mode) {
    this.mode = mode;
  }

  start() {
    const draw = () => {
      this.animationId = requestAnimationFrame(draw);

      const { timeData, freqData, bufferLength } = this.engine.getAnalyserData();
      const w = this.canvas.width;
      const h = this.canvas.height;
      const ctx = this.canvasCtx;

      // Clear with fade trail
      ctx.fillStyle = 'rgba(8, 8, 14, 0.3)';
      ctx.fillRect(0, 0, w, h);

      this.hue = (this.hue + 0.3) % 360;

      switch (this.mode) {
        case 'waveform':
          this._drawWaveform(ctx, timeData, bufferLength, w, h);
          break;
        case 'frequency':
          this._drawFrequency(ctx, freqData, bufferLength, w, h);
          break;
        case 'circular':
          this._drawCircular(ctx, freqData, timeData, bufferLength, w, h);
          break;
      }
    };

    draw();
  }

  stop() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  _drawWaveform(ctx, data, bufferLength, w, h) {
    const sliceWidth = w / bufferLength;
    let x = 0;

    // Glow effect
    ctx.shadowBlur = 12;
    ctx.shadowColor = `hsl(${this.hue}, 80%, 60%)`;

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = `hsl(${this.hue}, 80%, 65%)`;
    ctx.beginPath();

    for (let i = 0; i < bufferLength; i++) {
      const v = data[i] / 128.0;
      const y = (v * h) / 2;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      x += sliceWidth;
    }

    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Mirror line
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = `hsl(${(this.hue + 120) % 360}, 70%, 50%)`;
    ctx.beginPath();
    x = 0;
    for (let i = 0; i < bufferLength; i++) {
      const v = data[i] / 128.0;
      const y = h - (v * h) / 2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      x += sliceWidth;
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  _drawFrequency(ctx, data, bufferLength, w, h) {
    const barCount = 128;
    const step = Math.floor(bufferLength / barCount);
    const barWidth = w / barCount - 1;

    for (let i = 0; i < barCount; i++) {
      const val = data[i * step];
      const barHeight = (val / 255) * h * 0.9;
      const x = i * (barWidth + 1);
      const y = h - barHeight;

      const hue = (this.hue + i * 2) % 360;

      // Bar gradient
      const grad = ctx.createLinearGradient(x, y, x, h);
      grad.addColorStop(0, `hsla(${hue}, 85%, 65%, 0.9)`);
      grad.addColorStop(1, `hsla(${hue}, 85%, 30%, 0.3)`);

      ctx.fillStyle = grad;
      ctx.fillRect(x, y, barWidth, barHeight);

      // Top cap
      ctx.fillStyle = `hsl(${hue}, 90%, 75%)`;
      ctx.fillRect(x, y - 2, barWidth, 2);
    }
  }

  _drawCircular(ctx, freqData, timeData, bufferLength, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.3;
    const bars = 180;
    const step = Math.floor(bufferLength / bars);

    ctx.save();
    ctx.translate(cx, cy);

    for (let i = 0; i < bars; i++) {
      const val = freqData[i * step] / 255;
      const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
      const barLen = val * radius * 0.8 + 2;
      const hue = (this.hue + i * 2) % 360;

      ctx.save();
      ctx.rotate(angle);

      // Outer bars
      ctx.fillStyle = `hsla(${hue}, 80%, 60%, 0.8)`;
      ctx.fillRect(radius, -1.5, barLen, 3);

      // Inner bars (mirror)
      ctx.globalAlpha = 0.3;
      ctx.fillRect(radius - barLen * 0.3, -1, barLen * 0.3, 2);
      ctx.globalAlpha = 1;

      ctx.restore();
    }

    // Center circle pulse
    const avgFreq = freqData.reduce((a, b) => a + b, 0) / bufferLength;
    const pulse = (avgFreq / 255) * 20 + 5;

    const centerGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, pulse + radius * 0.15);
    centerGrad.addColorStop(0, `hsla(${this.hue}, 70%, 70%, 0.6)`);
    centerGrad.addColorStop(1, `hsla(${this.hue}, 70%, 30%, 0)`);

    ctx.fillStyle = centerGrad;
    ctx.beginPath();
    ctx.arc(0, 0, pulse + radius * 0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
