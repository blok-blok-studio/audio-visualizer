/**
 * App — glues everything together
 */
(async function () {
  const engine = new AudioEngine();
  let visualizer, codeEditor, osuGame;
  let initialized = false;

  // ====== Tab Switching ======
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');

      // Resize canvases on tab switch
      setTimeout(() => {
        if (visualizer) visualizer._resize();
        if (osuGame) osuGame._resize();
      }, 50);
    });
  });

  // ====== Init on first interaction ======
  async function initAudio() {
    if (initialized) return;
    initialized = true;

    await engine.init();

    codeEditor = new CodeEditor(engine);
    visualizer = new Visualizer(engine, 'visualizer');
    osuGame = new OsuGame(engine);

    visualizer.start();
    setupControls();
    setupGame();
  }

  // Lazy init on any user interaction
  document.addEventListener('click', initAudio, { once: true });
  document.addEventListener('keydown', initAudio, { once: true });

  // ====== Control Bindings ======
  function setupControls() {
    // Master volume
    bindSlider('master-volume', 'master-volume-val', (v) => {
      engine.setMasterVolume(parseFloat(v));
      return parseFloat(v).toFixed(2);
    });

    // Filter
    const filterTypeEl = document.getElementById('filter-type');
    filterTypeEl.addEventListener('change', () => engine.setFilterType(filterTypeEl.value));

    bindSlider('filter-freq', 'filter-freq-val', (v) => {
      engine.setFilterFrequency(parseFloat(v));
      return `${parseInt(v)} Hz`;
    });

    bindSlider('filter-q', 'filter-q-val', (v) => {
      engine.setFilterQ(parseFloat(v));
      return parseFloat(v).toFixed(1);
    });

    bindSlider('filter-gain', 'filter-gain-val', (v) => {
      engine.setFilterGain(parseFloat(v));
      return `${parseInt(v)} dB`;
    });

    document.getElementById('filter-enabled').addEventListener('change', (e) => {
      engine.toggleFilter(e.target.checked);
    });

    // Distortion
    bindSlider('distortion-amount', 'distortion-amount-val', (v) => {
      engine.setDistortionAmount(parseInt(v));
      return parseInt(v);
    });

    const distOversampleEl = document.getElementById('distortion-oversample');
    distOversampleEl.addEventListener('change', () => engine.setDistortionOversample(distOversampleEl.value));

    document.getElementById('distortion-enabled').addEventListener('change', (e) => {
      engine.toggleDistortion(e.target.checked);
    });

    // Delay
    bindSlider('delay-time', 'delay-time-val', (v) => {
      engine.setDelayTime(parseFloat(v));
      return `${parseFloat(v).toFixed(2)}s`;
    });

    bindSlider('delay-feedback', 'delay-feedback-val', (v) => {
      engine.setDelayFeedback(parseFloat(v));
      return parseFloat(v).toFixed(2);
    });

    bindSlider('delay-mix', 'delay-mix-val', (v) => {
      engine.setDelayMix(parseFloat(v));
      return parseFloat(v).toFixed(2);
    });

    document.getElementById('delay-enabled').addEventListener('change', (e) => {
      engine.toggleDelay(e.target.checked);
    });

    // Reverb
    bindSlider('reverb-duration', 'reverb-duration-val', (v) => {
      engine.setReverbDuration(parseFloat(v));
      return `${parseFloat(v).toFixed(1)}s`;
    });

    bindSlider('reverb-decay', 'reverb-decay-val', (v) => {
      engine.setReverbDecay(parseFloat(v));
      return parseFloat(v).toFixed(1);
    });

    bindSlider('reverb-mix', 'reverb-mix-val', (v) => {
      engine.setReverbMix(parseFloat(v));
      return parseFloat(v).toFixed(2);
    });

    document.getElementById('reverb-enabled').addEventListener('change', (e) => {
      engine.toggleReverb(e.target.checked);
    });

    // Visualizer mode
    document.querySelectorAll('.viz-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.viz-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        visualizer.setMode(btn.dataset.viz);
      });
    });

    // Presets
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = engine.applyPreset(btn.dataset.preset);
        if (preset) syncControlsToPreset(preset);
      });
    });
  }

  function setupGame() {
    document.getElementById('start-game').addEventListener('click', () => {
      if (osuGame.running) {
        osuGame.stop();
        document.getElementById('start-game').textContent = 'Start Game';
      } else {
        osuGame.start();
        document.getElementById('start-game').textContent = 'Stop Game';
      }
    });
  }

  // ====== Helpers ======

  function bindSlider(sliderId, valId, onChange) {
    const slider = document.getElementById(sliderId);
    const valEl = document.getElementById(valId);
    slider.addEventListener('input', () => {
      const display = onChange(slider.value);
      valEl.textContent = display;
    });
  }

  function syncControlsToPreset(p) {
    // Sync checkboxes
    document.getElementById('filter-enabled').checked = p.filter;
    document.getElementById('distortion-enabled').checked = p.distortion;
    document.getElementById('delay-enabled').checked = p.delay;
    document.getElementById('reverb-enabled').checked = p.reverb;

    // Sync sliders
    if (p.filterFreq) syncSlider('filter-freq', 'filter-freq-val', p.filterFreq, `${p.filterFreq} Hz`);
    if (p.filterQ) syncSlider('filter-q', 'filter-q-val', p.filterQ, p.filterQ.toFixed(1));
    if (p.filterType) document.getElementById('filter-type').value = p.filterType;
    if (p.distortionAmount !== undefined) syncSlider('distortion-amount', 'distortion-amount-val', p.distortionAmount, p.distortionAmount);
    if (p.distortionOversample) document.getElementById('distortion-oversample').value = p.distortionOversample;
    if (p.delayTime !== undefined) syncSlider('delay-time', 'delay-time-val', p.delayTime, `${p.delayTime.toFixed(2)}s`);
    if (p.delayFeedback !== undefined) syncSlider('delay-feedback', 'delay-feedback-val', p.delayFeedback, p.delayFeedback.toFixed(2));
    if (p.delayMix !== undefined) syncSlider('delay-mix', 'delay-mix-val', p.delayMix, p.delayMix.toFixed(2));
    if (p.reverbDuration) syncSlider('reverb-duration', 'reverb-duration-val', p.reverbDuration, `${p.reverbDuration.toFixed(1)}s`);
    if (p.reverbDecay) syncSlider('reverb-decay', 'reverb-decay-val', p.reverbDecay, p.reverbDecay.toFixed(1));
    if (p.reverbMix !== undefined) syncSlider('reverb-mix', 'reverb-mix-val', p.reverbMix, p.reverbMix.toFixed(2));
  }

  function syncSlider(sliderId, valId, value, display) {
    document.getElementById(sliderId).value = value;
    document.getElementById(valId).textContent = display;
  }
})();
