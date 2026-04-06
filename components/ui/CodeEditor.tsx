'use client';

import { useState, useEffect } from 'react';
import { EffectParams, DEFAULT_EFFECT_PARAMS } from '@/components/visualizer/AudioCanvas';
import { SynthParams, DEFAULT_SYNTH_PARAMS } from '@/lib/audio';

interface CodeEditorProps {
  effectParams: EffectParams;
  synthParams: SynthParams;
  onEffectChange: (params: EffectParams) => void;
  onSynthChange: (params: SynthParams) => void;
  isOpen: boolean;
  onToggle: () => void;
  isSynthActive: boolean;
}

type Tab = 'visual' | 'audio';

const OSC_TYPES: OscillatorType[] = ['sine', 'square', 'sawtooth', 'triangle'];

export default function CodeEditor({
  effectParams,
  synthParams,
  onEffectChange,
  onSynthChange,
  isOpen,
  onToggle,
  isSynthActive,
}: CodeEditorProps) {
  const [tab, setTab] = useState<Tab>('visual');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Generate code from current params
  const generateCode = (ep: EffectParams, sp: SynthParams) => {
    if (tab === 'visual') {
      const lines = Object.entries(ep).map(([k, v]) => `  ${k}: ${v},`);
      return `// ◈ VISUAL EFFECTS — LIVE\n// Change values to update in real-time\n{\n${lines.join('\n')}\n}`;
    } else {
      const lines = Object.entries(sp).map(([k, v]) =>
        `  ${k}: ${typeof v === 'string' ? `"${v}"` : v},`
      );
      return `// ♪ SYNTH ENGINE — LIVE\n// Tweak oscillators, LFO, filter\n{\n${lines.join('\n')}\n}`;
    }
  };

  useEffect(() => {
    setCode(generateCode(effectParams, synthParams));
    setError(null);
  }, [tab]);

  const parseAndApply = (newCode: string) => {
    setCode(newCode);
    setError(null);

    try {
      const match = newCode.match(/\{[\s\S]*\}/);
      if (!match) return;

      if (tab === 'visual') {
        const obj: Record<string, number> = {};
        const regex = /(\w+)\s*:\s*([\d.]+)/g;
        let m;
        while ((m = regex.exec(match[0])) !== null) {
          if (m[1] in DEFAULT_EFFECT_PARAMS && !isNaN(parseFloat(m[2]))) {
            obj[m[1]] = parseFloat(m[2]);
          }
        }
        if (Object.keys(obj).length > 0) {
          onEffectChange({ ...effectParams, ...obj });
        }
      } else {
        const numObj: Record<string, number> = {};
        const strObj: Record<string, string> = {};
        // Parse numbers
        const numRegex = /(\w+)\s*:\s*([\d.]+)/g;
        let nm;
        while ((nm = numRegex.exec(match[0])) !== null) {
          if (nm[1] in DEFAULT_SYNTH_PARAMS) numObj[nm[1]] = parseFloat(nm[2]);
        }
        // Parse strings (osc types)
        const strRegex = /(\w+)\s*:\s*"(\w+)"/g;
        let sm;
        while ((sm = strRegex.exec(match[0])) !== null) {
          if (sm[1] in DEFAULT_SYNTH_PARAMS) strObj[sm[1]] = sm[2];
        }
        if (Object.keys(numObj).length > 0 || Object.keys(strObj).length > 0) {
          onSynthChange({ ...synthParams, ...numObj, ...strObj } as SynthParams);
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Parse error');
    }
  };

  if (!isOpen) {
    return (
      <button
        onClick={onToggle}
        className="absolute top-2 right-3 z-30 px-2 py-1 text-[9px] font-[family-name:var(--font-mono)] uppercase tracking-y2k border border-accent/40 bg-surface/90 text-muted hover:text-primary hover:border-glow transition-all"
      >
        {'<>'} CODE
      </button>
    );
  }

  return (
    <div className="absolute top-2 right-3 z-30 w-80 border border-accent/40 bg-surface/95 backdrop-blur-md shadow-[0_0_30px_var(--glow)]">
      {/* Header with tabs */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-accent/20">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          <div className="flex gap-1">
            <button
              onClick={() => setTab('visual')}
              className={`text-[8px] font-[family-name:var(--font-mono)] uppercase tracking-y2k px-2 py-0.5 border transition-all
                ${tab === 'visual' ? 'border-glow text-primary bg-accent/20' : 'border-accent/20 text-muted hover:text-primary'}`}
            >
              ◈ VISUAL
            </button>
            <button
              onClick={() => setTab('audio')}
              className={`text-[8px] font-[family-name:var(--font-mono)] uppercase tracking-y2k px-2 py-0.5 border transition-all
                ${tab === 'audio' ? 'border-glow text-primary bg-accent/20' : 'border-accent/20 text-muted hover:text-primary'}`}
            >
              ♪ AUDIO
            </button>
          </div>
        </div>
        <div className="flex gap-1">
          <button
            onClick={() => {
              if (tab === 'visual') {
                onEffectChange({ ...DEFAULT_EFFECT_PARAMS });
                setCode(generateCode(DEFAULT_EFFECT_PARAMS, synthParams));
              } else {
                onSynthChange({ ...DEFAULT_SYNTH_PARAMS });
                setCode(generateCode(effectParams, DEFAULT_SYNTH_PARAMS));
              }
              setError(null);
            }}
            className="text-[8px] font-[family-name:var(--font-mono)] text-muted hover:text-primary px-1.5 py-0.5 border border-accent/20 hover:border-accent/50 transition-all uppercase"
          >
            RESET
          </button>
          <button
            onClick={onToggle}
            className="text-[8px] font-[family-name:var(--font-mono)] text-muted hover:text-primary px-1.5 py-0.5 border border-accent/20 hover:border-accent/50 transition-all"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Code area */}
      <textarea
        value={code}
        onChange={(e) => parseAndApply(e.target.value)}
        spellCheck={false}
        className="w-full h-48 bg-transparent text-[10px] font-[family-name:var(--font-mono)] text-primary p-3 resize-none focus:outline-none leading-relaxed"
        style={{ tabSize: 2 }}
      />

      {/* Status */}
      <div className="px-3 py-1 border-t border-accent/20 flex justify-between items-center">
        {error ? (
          <span className="text-[8px] font-[family-name:var(--font-mono)] text-red-400 truncate">{error}</span>
        ) : (
          <span className="text-[8px] font-[family-name:var(--font-mono)] text-green-400/60">● SYNCED</span>
        )}
        <span className="text-[8px] font-[family-name:var(--font-mono)] text-muted/40">REAL-TIME</span>
      </div>

      {/* Quick sliders */}
      <div className="px-3 py-2 border-t border-accent/20 space-y-1.5 max-h-52 overflow-y-auto">
        <div className="text-[8px] font-[family-name:var(--font-mono)] text-muted uppercase tracking-y2k-wide pb-1">
          {tab === 'visual' ? 'VISUAL CONTROLS' : 'SYNTH CONTROLS'}
        </div>

        {tab === 'visual' ? (
          <>
            {([
              { key: 'particleCount', label: 'PARTICLES', min: 0, max: 100, step: 5 },
              { key: 'explosionSize', label: 'EXPLOSION', min: 0.2, max: 3, step: 0.1 },
              { key: 'glowIntensity', label: 'GLOW', min: 0, max: 3, step: 0.1 },
              { key: 'beatSensitivity', label: 'BEAT SENS', min: 0.05, max: 0.5, step: 0.01 },
              { key: 'trailLength', label: 'TRAIL', min: 100, max: 2000, step: 50 },
              { key: 'starCount', label: 'STARS', min: 10, max: 300, step: 10 },
              { key: 'scanlineOpacity', label: 'SCANLINES', min: 0, max: 0.3, step: 0.01 },
            ] as const).map(({ key, label, min, max, step }) => (
              <SliderRow
                key={key} label={label} min={min} max={max} step={step}
                value={effectParams[key]}
                onChange={(val) => {
                  const newP = { ...effectParams, [key]: val };
                  onEffectChange(newP);
                  setCode(generateCode(newP, synthParams));
                }}
              />
            ))}
          </>
        ) : (
          <>
            {/* Oscillator type selectors */}
            {(['osc1Type', 'osc2Type', 'osc3Type'] as const).map((key, i) => (
              <div key={key} className="flex items-center gap-2">
                <span className="text-[8px] font-[family-name:var(--font-mono)] text-muted w-14 shrink-0">OSC{i + 1}</span>
                <div className="flex gap-0.5 flex-1">
                  {OSC_TYPES.map(t => (
                    <button
                      key={t}
                      onClick={() => {
                        const newP = { ...synthParams, [key]: t };
                        onSynthChange(newP);
                        setCode(generateCode(effectParams, newP));
                      }}
                      className={`text-[7px] font-[family-name:var(--font-mono)] px-1.5 py-0.5 border uppercase transition-all
                        ${synthParams[key] === t
                          ? 'border-glow text-primary bg-accent/20'
                          : 'border-accent/20 text-muted hover:text-primary'}`}
                    >
                      {t.slice(0, 3)}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {([
              { key: 'osc1Freq', label: 'OSC1 FREQ', min: 20, max: 440, step: 1 },
              { key: 'osc2Freq', label: 'OSC2 FREQ', min: 20, max: 440, step: 1 },
              { key: 'osc3Freq', label: 'OSC3 FREQ', min: 20, max: 440, step: 1 },
              { key: 'osc1Gain', label: 'OSC1 VOL', min: 0, max: 0.3, step: 0.01 },
              { key: 'osc2Gain', label: 'OSC2 VOL', min: 0, max: 0.3, step: 0.01 },
              { key: 'osc3Gain', label: 'OSC3 VOL', min: 0, max: 0.3, step: 0.01 },
              { key: 'lfoRate', label: 'LFO RATE', min: 0.05, max: 20, step: 0.05 },
              { key: 'lfoDepth', label: 'LFO DEPTH', min: 0, max: 50, step: 1 },
              { key: 'filterFreq', label: 'FILTER', min: 50, max: 10000, step: 50 },
              { key: 'filterQ', label: 'RESONANCE', min: 0.1, max: 20, step: 0.1 },
              { key: 'distortion', label: 'DISTORT', min: 0, max: 1, step: 0.01 },
            ] as const).map(({ key, label, min, max, step }) => (
              <SliderRow
                key={key} label={label} min={min} max={max} step={step}
                value={synthParams[key] as number}
                onChange={(val) => {
                  const newP = { ...synthParams, [key]: val };
                  onSynthChange(newP);
                  setCode(generateCode(effectParams, newP));
                }}
                disabled={!isSynthActive}
              />
            ))}
            {!isSynthActive && (
              <div className="text-[8px] font-[family-name:var(--font-mono)] text-muted/50 text-center py-1">
                START SYNTH TO ENABLE AUDIO CONTROLS
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function SliderRow({ label, value, min, max, step, onChange, disabled }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; disabled?: boolean;
}) {
  const displayVal = step >= 1 ? Math.round(value) : value.toFixed(step < 0.1 ? 2 : 1);
  return (
    <div className={`flex items-center gap-2 ${disabled ? 'opacity-30' : ''}`}>
      <span className="text-[8px] font-[family-name:var(--font-mono)] text-muted w-16 shrink-0">{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="flex-1 h-1 appearance-none bg-surface-light cursor-pointer
          [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-2 [&::-webkit-slider-thumb]:h-2
          [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:border-0
          disabled:cursor-not-allowed"
      />
      <span className="text-[8px] font-[family-name:var(--font-mono)] text-primary w-12 text-right">{displayVal}</span>
    </div>
  );
}
