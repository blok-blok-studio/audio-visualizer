/**
 * AudioEngine — core Web Audio API sound engine
 * Manages the audio graph: source → filter → distortion → delay → reverb → master gain → destination
 */
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.analyser = null;

    // Effect nodes
    this.filter = null;
    this.distortion = null;
    this.delayNode = null;
    this.delayFeedback = null;
    this.delayMix = null;
    this.delayDry = null;
    this.reverbNode = null;
    this.reverbMix = null;
    this.reverbDry = null;

    // Track user-created nodes for cleanup
    this.userNodes = [];

    // Effect enabled states
    this.filterEnabled = false;
    this.distortionEnabled = false;
    this.delayEnabled = false;
    this.reverbEnabled = false;
  }

  async init() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();

    // Create analyser
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.8;

    // Master gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.5;

    // === Build the effects chain ===

    // Filter (biquad)
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 2000;
    this.filter.Q.value = 1;
    this.filter.gain.value = 0;

    // Distortion (waveshaper)
    this.distortion = this.ctx.createWaveShaper();
    this.distortion.curve = this._makeDistortionCurve(0);
    this.distortion.oversample = 'none';

    // Delay
    this.delayNode = this.ctx.createDelay(5.0);
    this.delayNode.delayTime.value = 0.3;
    this.delayFeedback = this.ctx.createGain();
    this.delayFeedback.gain.value = 0.4;
    this.delayMix = this.ctx.createGain();
    this.delayMix.gain.value = 0.3;
    this.delayDry = this.ctx.createGain();
    this.delayDry.gain.value = 1.0;

    // Delay feedback loop
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayNode.connect(this.delayMix);

    // Reverb (convolver)
    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = this._createReverbImpulse(1.5, 2);
    this.reverbMix = this.ctx.createGain();
    this.reverbMix.gain.value = 0.3;
    this.reverbDry = this.ctx.createGain();
    this.reverbDry.gain.value = 1.0;

    // Connect the chain
    this._rebuildChain();

    return this;
  }

  /**
   * Rebuild the audio routing chain based on which effects are enabled.
   * Chain: masterGain → [filter] → [distortion] → [delay] → [reverb] → analyser → destination
   */
  _rebuildChain() {
    // Disconnect everything from master onward
    this.masterGain.disconnect();
    this.filter.disconnect();
    this.distortion.disconnect();
    this.delayDry.disconnect();
    this.delayMix.disconnect();
    this.reverbDry.disconnect();
    this.reverbMix.disconnect();
    this.reverbNode.disconnect();
    this.analyser.disconnect();

    // Keep delay feedback loop intact
    // (delayNode → delayFeedback → delayNode is always connected)

    let current = this.masterGain;

    if (this.filterEnabled) {
      current.connect(this.filter);
      current = this.filter;
    }

    if (this.distortionEnabled) {
      current.connect(this.distortion);
      current = this.distortion;
    }

    if (this.delayEnabled) {
      // Wet path
      current.connect(this.delayNode);
      this.delayMix.connect(this.analyser);
      // Dry path
      current.connect(this.delayDry);
      this.delayDry.connect(this.analyser);
    }

    if (this.reverbEnabled && !this.delayEnabled) {
      // Wet path
      current.connect(this.reverbNode);
      this.reverbNode.connect(this.reverbMix);
      this.reverbMix.connect(this.analyser);
      // Dry path
      current.connect(this.reverbDry);
      this.reverbDry.connect(this.analyser);
    } else if (this.reverbEnabled && this.delayEnabled) {
      // Apply reverb after delay
      this.delayMix.disconnect();
      this.delayDry.disconnect();

      // Delay wet → reverb
      this.delayMix.connect(this.reverbNode);
      this.reverbNode.connect(this.reverbMix);
      this.reverbMix.connect(this.analyser);
      // Delay dry → reverb dry
      this.delayDry.connect(this.reverbDry);
      this.reverbDry.connect(this.analyser);
    }

    if (!this.delayEnabled && !this.reverbEnabled) {
      current.connect(this.analyser);
    }

    this.analyser.connect(this.ctx.destination);
  }

  // ====== Effect Controls ======

  setMasterVolume(val) {
    this.masterGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.01);
  }

  setFilterType(type) {
    this.filter.type = type;
  }

  setFilterFrequency(freq) {
    this.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.01);
  }

  setFilterQ(q) {
    this.filter.Q.setTargetAtTime(q, this.ctx.currentTime, 0.01);
  }

  setFilterGain(gain) {
    this.filter.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.01);
  }

  toggleFilter(enabled) {
    this.filterEnabled = enabled;
    this._rebuildChain();
  }

  setDistortionAmount(amount) {
    this.distortion.curve = this._makeDistortionCurve(amount);
  }

  setDistortionOversample(val) {
    this.distortion.oversample = val;
  }

  toggleDistortion(enabled) {
    this.distortionEnabled = enabled;
    this._rebuildChain();
  }

  setDelayTime(time) {
    this.delayNode.delayTime.setTargetAtTime(time, this.ctx.currentTime, 0.01);
  }

  setDelayFeedback(val) {
    this.delayFeedback.gain.setTargetAtTime(val, this.ctx.currentTime, 0.01);
  }

  setDelayMix(val) {
    this.delayMix.gain.setTargetAtTime(val, this.ctx.currentTime, 0.01);
    this.delayDry.gain.setTargetAtTime(1 - val * 0.5, this.ctx.currentTime, 0.01);
  }

  toggleDelay(enabled) {
    this.delayEnabled = enabled;
    this._rebuildChain();
  }

  setReverbDuration(duration) {
    const decay = parseFloat(document.getElementById('reverb-decay')?.value || 2);
    this.reverbNode.buffer = this._createReverbImpulse(duration, decay);
  }

  setReverbDecay(decay) {
    const duration = parseFloat(document.getElementById('reverb-duration')?.value || 1.5);
    this.reverbNode.buffer = this._createReverbImpulse(duration, decay);
  }

  setReverbMix(val) {
    this.reverbMix.gain.setTargetAtTime(val, this.ctx.currentTime, 0.01);
    this.reverbDry.gain.setTargetAtTime(1 - val * 0.5, this.ctx.currentTime, 0.01);
  }

  toggleReverb(enabled) {
    this.reverbEnabled = enabled;
    this._rebuildChain();
  }

  // ====== Presets ======

  applyPreset(name) {
    const presets = {
      clean: {
        filter: false, distortion: false, delay: false, reverb: false
      },
      ambient: {
        filter: true, filterType: 'lowpass', filterFreq: 800, filterQ: 0.7,
        distortion: false,
        delay: true, delayTime: 0.4, delayFeedback: 0.6, delayMix: 0.5,
        reverb: true, reverbDuration: 3, reverbDecay: 5, reverbMix: 0.6
      },
      distorted: {
        filter: true, filterType: 'lowpass', filterFreq: 3000, filterQ: 2,
        distortion: true, distortionAmount: 60, distortionOversample: '4x',
        delay: false, reverb: false
      },
      space: {
        filter: true, filterType: 'highpass', filterFreq: 200, filterQ: 0.5,
        distortion: false,
        delay: true, delayTime: 0.5, delayFeedback: 0.7, delayMix: 0.6,
        reverb: true, reverbDuration: 4, reverbDecay: 8, reverbMix: 0.7
      },
      telephone: {
        filter: true, filterType: 'bandpass', filterFreq: 2000, filterQ: 10,
        distortion: true, distortionAmount: 20, distortionOversample: 'none',
        delay: false, reverb: false
      }
    };

    const p = presets[name];
    if (!p) return;

    // Apply filter
    this.filterEnabled = p.filter;
    if (p.filterType) this.filter.type = p.filterType;
    if (p.filterFreq) this.filter.frequency.value = p.filterFreq;
    if (p.filterQ) this.filter.Q.value = p.filterQ;

    // Apply distortion
    this.distortionEnabled = p.distortion;
    if (p.distortionAmount !== undefined) this.distortion.curve = this._makeDistortionCurve(p.distortionAmount);
    if (p.distortionOversample) this.distortion.oversample = p.distortionOversample;

    // Apply delay
    this.delayEnabled = p.delay;
    if (p.delayTime !== undefined) this.delayNode.delayTime.value = p.delayTime;
    if (p.delayFeedback !== undefined) this.delayFeedback.gain.value = p.delayFeedback;
    if (p.delayMix !== undefined) this.delayMix.gain.value = p.delayMix;

    // Apply reverb
    this.reverbEnabled = p.reverb;
    if (p.reverbDuration && p.reverbDecay) {
      this.reverbNode.buffer = this._createReverbImpulse(p.reverbDuration, p.reverbDecay);
    }
    if (p.reverbMix !== undefined) this.reverbMix.gain.value = p.reverbMix;

    this._rebuildChain();
    return p;
  }

  // ====== User Code Execution ======

  stopUserNodes() {
    this.userNodes.forEach(node => {
      try {
        if (node.stop) node.stop();
        if (node.disconnect) node.disconnect();
      } catch (e) {
        // Node may already be stopped
      }
    });
    this.userNodes = [];
  }

  trackNode(node) {
    this.userNodes.push(node);
    // Wrap start to track oscillators
    const origStart = node.start?.bind(node);
    if (origStart && node instanceof OscillatorNode) {
      node.start = (...args) => {
        origStart(...args);
      };
    }
    return node;
  }

  // ====== Helpers ======

  _makeDistortionCurve(amount) {
    const k = amount;
    const samples = 44100;
    const curve = new Float32Array(samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  _createReverbImpulse(duration, decay) {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const impulse = this.ctx.createBuffer(2, length, sampleRate);
    const left = impulse.getChannelData(0);
    const right = impulse.getChannelData(1);

    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const envelope = Math.pow(1 - t / duration, decay);
      left[i] = (Math.random() * 2 - 1) * envelope;
      right[i] = (Math.random() * 2 - 1) * envelope;
    }

    return impulse;
  }

  // Play a short hit sound for the osu game
  playHitSound(frequency = 800, type = 'sine', duration = 0.1) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  // Play a drum-like hit for osu
  playDrumHit() {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const noise = this._createNoiseBuffer(0.08);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.15);

    // Noise layer
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.08);
    noise.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start();
    noise.stop(this.ctx.currentTime + 0.08);
  }

  _createNoiseBuffer(duration) {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    return source;
  }

  getAnalyserData() {
    const bufferLength = this.analyser.frequencyBinCount;
    const timeData = new Uint8Array(bufferLength);
    const freqData = new Uint8Array(bufferLength);
    this.analyser.getByteTimeDomainData(timeData);
    this.analyser.getByteFrequencyData(freqData);
    return { timeData, freqData, bufferLength };
  }
}
