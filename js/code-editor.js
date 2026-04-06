/**
 * CodeEditor — runs user-written JavaScript against the AudioEngine
 * Provides `ctx`, `master`, and `destination` to user code
 */
class CodeEditor {
  constructor(engine) {
    this.engine = engine;
    this.editorEl = document.getElementById('code-editor');
    this.outputEl = document.getElementById('code-output');
    this.runBtn = document.getElementById('run-code');
    this.stopBtn = document.getElementById('stop-code');

    this.runBtn.addEventListener('click', () => this.run());
    this.stopBtn.addEventListener('click', () => this.stop());

    // Tab key support in textarea
    this.editorEl.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = this.editorEl.selectionStart;
        const end = this.editorEl.selectionEnd;
        this.editorEl.value =
          this.editorEl.value.substring(0, start) +
          '  ' +
          this.editorEl.value.substring(end);
        this.editorEl.selectionStart = this.editorEl.selectionEnd = start + 2;
      }
      // Ctrl/Cmd + Enter to run
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        this.run();
      }
    });
  }

  run() {
    // Stop any previous user nodes
    this.engine.stopUserNodes();

    // Resume audio context if suspended
    if (this.engine.ctx.state === 'suspended') {
      this.engine.ctx.resume();
    }

    const code = this.editorEl.value;

    try {
      // Create a wrapped function that provides audio context globals
      const wrappedCode = `
        (function(ctx, master, destination, engine) {
          // Wrap createOscillator to track nodes
          const _origCreateOsc = ctx.createOscillator.bind(ctx);
          ctx.createOscillator = function() {
            const node = _origCreateOsc();
            engine.trackNode(node);
            return node;
          };

          const _origCreateBufferSrc = ctx.createBufferSource.bind(ctx);
          ctx.createBufferSource = function() {
            const node = _origCreateBufferSrc();
            engine.trackNode(node);
            return node;
          };

          ${code}
        })
      `;

      const fn = eval(wrappedCode);
      fn(this.engine.ctx, this.engine.masterGain, this.engine.ctx.destination, this.engine);

      this.outputEl.textContent = 'Running... (Ctrl+Enter to re-run)';
      this.outputEl.className = 'success';
    } catch (err) {
      this.outputEl.textContent = `Error: ${err.message}`;
      this.outputEl.className = 'error';
    }
  }

  stop() {
    this.engine.stopUserNodes();
    this.outputEl.textContent = 'Stopped.';
    this.outputEl.className = '';
  }

  loadSnippet(code) {
    this.editorEl.value = code;
  }
}
