export interface SynthParams {
  osc1Type: OscillatorType;
  osc1Freq: number;
  osc1Gain: number;
  osc2Type: OscillatorType;
  osc2Freq: number;
  osc2Gain: number;
  osc3Type: OscillatorType;
  osc3Freq: number;
  osc3Gain: number;
  lfoRate: number;
  lfoDepth: number;
  filterFreq: number;
  filterQ: number;
  reverbMix: number;
  distortion: number;
}

export const DEFAULT_SYNTH_PARAMS: SynthParams = {
  osc1Type: 'sawtooth',
  osc1Freq: 55,
  osc1Gain: 0.08,
  osc2Type: 'square',
  osc2Freq: 82.5,
  osc2Gain: 0.08,
  osc3Type: 'sine',
  osc3Freq: 110,
  osc3Gain: 0.15,
  lfoRate: 0.3,
  lfoDepth: 8,
  filterFreq: 2000,
  filterQ: 1,
  reverbMix: 0.3,
  distortion: 0,
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: AudioBufferSourceNode | MediaStreamAudioSourceNode | MediaElementAudioSourceNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private oscGains: GainNode[] = [];
  private gainNode: GainNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGainNode: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private distortionNode: WaveShaperNode | null = null;
  private audioElement: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private _frequencyData: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private _timeData: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private _isPlaying = false;
  private _isSynth = false;

  get frequencyData(): Uint8Array<ArrayBuffer> {
    if (this.analyser) {
      this.analyser.getByteFrequencyData(this._frequencyData);
    }
    return this._frequencyData;
  }

  get timeData(): Uint8Array<ArrayBuffer> {
    if (this.analyser) {
      this.analyser.getByteTimeDomainData(this._timeData);
    }
    return this._timeData;
  }

  get isPlaying(): boolean {
    return this._isPlaying;
  }

  get isSynth(): boolean {
    return this._isSynth;
  }

  get fftSize(): number {
    return this.analyser?.fftSize ?? 2048;
  }

  private ensureContext() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.8;
      this._frequencyData = new Uint8Array(this.analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
      this._timeData = new Uint8Array(this.analyser.fftSize) as Uint8Array<ArrayBuffer>;
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 0.3;

      // Filter
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 2000;
      this.filter.Q.value = 1;

      // Distortion
      this.distortionNode = this.ctx.createWaveShaper();
      this.distortionNode.oversample = '4x';

      // Chain: gainNode -> filter -> distortion -> analyser -> destination
      this.gainNode.connect(this.filter);
      this.filter.connect(this.distortionNode);
      this.distortionNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 44100;
    const curve = new Float32Array(samples);
    if (amount <= 0) {
      // Linear (no distortion)
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = x;
      }
    } else {
      const k = amount * 100;
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
      }
    }
    return curve;
  }

  startSynth(params: SynthParams = DEFAULT_SYNTH_PARAMS) {
    this.stop();
    this.ensureContext();

    const oscConfigs = [
      { type: params.osc1Type, freq: params.osc1Freq, gain: params.osc1Gain },
      { type: params.osc2Type, freq: params.osc2Freq, gain: params.osc2Gain },
      { type: params.osc3Type, freq: params.osc3Freq, gain: params.osc3Gain },
    ];

    this.oscGains = [];
    oscConfigs.forEach(({ type, freq, gain }) => {
      const osc = this.ctx!.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;

      const oscGain = this.ctx!.createGain();
      oscGain.gain.value = gain;

      osc.connect(oscGain);
      oscGain.connect(this.gainNode!);
      osc.start();
      this.oscillators.push(osc);
      this.oscGains.push(oscGain);
    });

    // LFO
    this.lfo = this.ctx!.createOscillator();
    this.lfo.type = 'sine';
    this.lfo.frequency.value = params.lfoRate;
    this.lfoGainNode = this.ctx!.createGain();
    this.lfoGainNode.gain.value = params.lfoDepth;
    this.lfo.connect(this.lfoGainNode);
    this.lfoGainNode.connect(this.oscillators[0].frequency);
    this.lfoGainNode.connect(this.oscillators[1].frequency);
    this.lfo.start();

    // Filter
    if (this.filter) {
      this.filter.frequency.value = params.filterFreq;
      this.filter.Q.value = params.filterQ;
    }

    // Distortion
    if (this.distortionNode) {
      this.distortionNode.curve = this.makeDistortionCurve(params.distortion);
    }

    this._isPlaying = true;
    this._isSynth = true;
  }

  /** Live-update synth parameters without restarting */
  updateSynthParams(params: SynthParams) {
    if (!this._isSynth || !this.ctx) return;

    const now = this.ctx.currentTime;

    // Update oscillator frequencies and types
    const oscConfigs = [
      { type: params.osc1Type, freq: params.osc1Freq, gain: params.osc1Gain },
      { type: params.osc2Type, freq: params.osc2Freq, gain: params.osc2Gain },
      { type: params.osc3Type, freq: params.osc3Freq, gain: params.osc3Gain },
    ];

    this.oscillators.forEach((osc, i) => {
      if (i < oscConfigs.length) {
        try { osc.type = oscConfigs[i].type; } catch {}
        osc.frequency.setTargetAtTime(oscConfigs[i].freq, now, 0.05);
      }
    });

    this.oscGains.forEach((g, i) => {
      if (i < oscConfigs.length) {
        g.gain.setTargetAtTime(oscConfigs[i].gain, now, 0.05);
      }
    });

    // LFO
    if (this.lfo) {
      this.lfo.frequency.setTargetAtTime(params.lfoRate, now, 0.05);
    }
    if (this.lfoGainNode) {
      this.lfoGainNode.gain.setTargetAtTime(params.lfoDepth, now, 0.05);
    }

    // Filter
    if (this.filter) {
      this.filter.frequency.setTargetAtTime(params.filterFreq, now, 0.05);
      this.filter.Q.setTargetAtTime(params.filterQ, now, 0.05);
    }

    // Distortion
    if (this.distortionNode) {
      this.distortionNode.curve = this.makeDistortionCurve(params.distortion);
    }
  }

  async startMicrophone() {
    this.stop();
    this.ensureContext();

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const source = this.ctx!.createMediaStreamSource(stream);
    source.connect(this.analyser!);
    this.source = source;
    this._isPlaying = true;
    this._isSynth = false;
  }

  async loadFile(file: File) {
    this.stop();
    this.ensureContext();

    // Clean up previous object URL
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }

    // Use HTMLAudioElement + MediaElementSource for streaming.
    // This avoids decoding the entire file into memory which crashes on large files.
    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'auto';

    this.objectUrl = URL.createObjectURL(file);
    audio.src = this.objectUrl;
    this.audioElement = audio;

    // Wait for enough data to play
    await new Promise<void>((resolve, reject) => {
      const onCanPlay = () => {
        audio.removeEventListener('canplay', onCanPlay);
        audio.removeEventListener('error', onError);
        resolve();
      };
      const onError = () => {
        audio.removeEventListener('canplay', onCanPlay);
        audio.removeEventListener('error', onError);
        reject(new Error('Failed to load audio file'));
      };
      audio.addEventListener('canplay', onCanPlay);
      audio.addEventListener('error', onError);
      // Trigger load
      audio.load();
    });

    const source = this.ctx!.createMediaElementSource(audio);
    source.connect(this.gainNode!);
    this.source = source;

    try {
      await audio.play();
    } catch (e) {
      // Autoplay blocked — user will need to interact first
      console.warn('Audio play blocked:', e);
    }

    this._isPlaying = true;
    this._isSynth = false;
  }

  setVolume(value: number) {
    if (this.gainNode) {
      this.gainNode.gain.value = Math.max(0, Math.min(1, value));
    }
  }

  stop() {
    this.oscillators.forEach(osc => {
      try { osc.stop(); } catch {}
    });
    this.oscillators = [];
    this.oscGains = [];

    if (this.lfo) {
      try { this.lfo.stop(); } catch {}
      this.lfo = null;
      this.lfoGainNode = null;
    }

    if (this.source) {
      try {
        if ('stop' in this.source) (this.source as AudioBufferSourceNode).stop();
        if ('mediaStream' in this.source) {
          (this.source as MediaStreamAudioSourceNode).mediaStream
            .getTracks()
            .forEach(t => t.stop());
        }
      } catch {}
      this.source = null;
    }

    if (this.audioElement) {
      this.audioElement.pause();
      this.audioElement.src = '';
      this.audioElement = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }

    this._isPlaying = false;
    this._isSynth = false;
  }

  destroy() {
    this.stop();
    if (this.ctx) {
      this.ctx.close();
      this.ctx = null;
      this.analyser = null;
      this.gainNode = null;
      this.filter = null;
      this.distortionNode = null;
    }
  }

  detectBPM(): number {
    const freq = this.frequencyData;
    let energy = 0;
    for (let i = 0; i < 10; i++) {
      energy += freq[i];
    }
    return Math.max(60, Math.min(180, 60 + energy / 20));
  }
}
