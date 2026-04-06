'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { PaletteName, palettes, applyPalette } from '@/lib/colors';
import { AudioEngine, SynthParams, DEFAULT_SYNTH_PARAMS } from '@/lib/audio';
import { startRecording, downloadBlob, exportPNG } from '@/lib/export';
import AudioCanvas, { VisualizerMode, EffectParams, DEFAULT_EFFECT_PARAMS } from '@/components/visualizer/AudioCanvas';
import Button from '@/components/ui/Button';
import ColorPicker from '@/components/ui/ColorPicker';
import Slider from '@/components/ui/Slider';
import PixelGrid from '@/components/ui/PixelGrid';
import CodeEditor from '@/components/ui/CodeEditor';
import Link from 'next/link';

const MODES: { value: VisualizerMode; label: string }[] = [
  { value: 'bars', label: 'BARS' },
  { value: 'waveform', label: 'WAVE' },
  { value: 'radial', label: 'RADIAL' },
  { value: 'matrix', label: 'MATRIX' },
  { value: 'spiral', label: 'SPIRAL' },
];

const SIZES = [
  { label: '1080x1080', w: 1080, h: 1080 },
  { label: '1080x1920', w: 1080, h: 1920 },
  { label: '1920x1080', w: 1920, h: 1080 },
];

export default function VisualizerPage() {
  const [paletteName, setPaletteName] = useState<PaletteName>('chrome');
  const [mode, setMode] = useState<VisualizerMode>('bars');
  const [overlayText, setOverlayText] = useState('');
  const [sizeIndex, setSizeIndex] = useState(0);
  const [volume, setVolume] = useState(30);
  const [isRecording, setIsRecording] = useState(false);
  const [audioSource, setAudioSource] = useState<'none' | 'synth' | 'mic' | 'file'>('none');
  const [showScanlines, setShowScanlines] = useState(true);
  const [showReadouts, setShowReadouts] = useState(true);
  const [showWatermark, setShowWatermark] = useState(true);
  const [effectParams, setEffectParams] = useState<EffectParams>(DEFAULT_EFFECT_PARAMS);
  const [synthParams, setSynthParams] = useState<SynthParams>(DEFAULT_SYNTH_PARAMS);
  const [codeEditorOpen, setCodeEditorOpen] = useState(false);

  const [audioEngine, setAudioEngine] = useState<AudioEngine | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const recorderRef = useRef<{ stop: () => Promise<Blob> } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const palette = palettes[paletteName];
  const size = SIZES[sizeIndex];

  useEffect(() => {
    const engine = new AudioEngine();
    setAudioEngine(engine);
    return () => {
      engine.destroy();
    };
  }, []);

  useEffect(() => {
    applyPalette(palette);
  }, [palette]);

  useEffect(() => {
    audioEngine?.setVolume(volume / 100);
  }, [volume, audioEngine]);

  const startSynth = useCallback(() => {
    audioEngine?.startSynth(synthParams);
    setAudioSource('synth');
  }, [audioEngine, synthParams]);

  const handleSynthParamChange = useCallback((newParams: SynthParams) => {
    setSynthParams(newParams);
    if (audioEngine?.isSynth) {
      audioEngine.updateSynthParams(newParams);
    }
  }, [audioEngine]);

  const startMic = useCallback(async () => {
    await audioEngine?.startMicrophone();
    setAudioSource('mic');
  }, [audioEngine]);

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && audioEngine) {
      try {
        await audioEngine.loadFile(file);
        setAudioSource('file');
      } catch (err) {
        console.error('Failed to load audio:', err);
      }
    }
  }, [audioEngine]);

  const stopAudio = useCallback(() => {
    audioEngine?.stop();
    setAudioSource('none');
  }, [audioEngine]);

  const handleRecord = useCallback(async () => {
    if (isRecording && recorderRef.current) {
      const blob = await recorderRef.current.stop();
      downloadBlob(blob, `y2k-visualizer-${Date.now()}.webm`);
      recorderRef.current = null;
      setIsRecording(false);
    } else if (canvasRef.current) {
      const recorder = startRecording({ canvas: canvasRef.current });
      recorderRef.current = recorder;
      setIsRecording(true);
    }
  }, [isRecording]);

  const handleExportPNG = useCallback(() => {
    if (canvasRef.current) {
      exportPNG(canvasRef.current, `y2k-visualizer-${Date.now()}.png`);
    }
  }, []);

  if (!audioEngine) return null;

  return (
    <div className="relative h-full flex flex-col">
      <PixelGrid opacity={0.02} />

      {/* Top toolbar */}
      <div className="relative z-10 flex items-center gap-3 p-3 border-b border-accent/20 bg-surface/80 backdrop-blur-sm flex-wrap">
        {/* Logo + Agency */}
        <div className="flex items-center gap-2 mr-1">
          <div className="font-[family-name:var(--font-pixel)] text-[9px] text-primary tracking-y2k-wide">
            Y2K<span className="text-muted">.VIS</span>
          </div>
          <span className="text-[7px] font-[family-name:var(--font-mono)] text-muted/40 tracking-y2k hidden md:inline">
            BY BLOKBLOK
          </span>
        </div>
        <Link href="/beatmap">
          <Button size="sm" variant="ghost" className="text-[8px]">
            ◎ CLAUDE MAP
          </Button>
        </Link>

        <div className="w-px h-6 bg-accent/20" />

        <div className="flex gap-1">
          {MODES.map((m) => (
            <Button
              key={m.value}
              size="sm"
              variant="ghost"
              active={mode === m.value}
              onClick={() => setMode(m.value)}
            >
              {m.label}
            </Button>
          ))}
        </div>

        <div className="w-px h-6 bg-accent/20" />

        <ColorPicker active={paletteName} onChange={setPaletteName} />

        <div className="w-px h-6 bg-accent/20" />

        <div className="flex gap-1">
          {SIZES.map((s, i) => (
            <Button
              key={s.label}
              size="sm"
              variant="ghost"
              active={sizeIndex === i}
              onClick={() => setSizeIndex(i)}
            >
              {s.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Canvas area — full bleed */}
      <div className="flex-1 relative overflow-hidden">
        <AudioCanvas
          audioEngine={audioEngine}
          palette={palette}
          mode={mode}
          overlayText={overlayText}
          canvasSize={{ width: size.w, height: size.h }}
          showScanlines={showScanlines}
          showReadouts={showReadouts}
          showWatermark={showWatermark}
          canvasRef={canvasRef}
          effectParams={effectParams}
        />

        {/* Live code editor overlay */}
        <CodeEditor
          effectParams={effectParams}
          synthParams={synthParams}
          onEffectChange={setEffectParams}
          onSynthChange={handleSynthParamChange}
          isOpen={codeEditorOpen}
          onToggle={() => setCodeEditorOpen(!codeEditorOpen)}
          isSynthActive={audioSource === 'synth'}
        />
      </div>

      {/* Bottom controls */}
      <div className="relative z-10 border-t border-accent/20 bg-surface/80 backdrop-blur-sm p-3">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Audio sources */}
          <div className="flex gap-1">
            <Button
              size="sm"
              variant={audioSource === 'synth' ? 'accent' : 'default'}
              onClick={audioSource === 'synth' ? stopAudio : startSynth}
            >
              {audioSource === 'synth' ? '■ SYNTH' : '▶ SYNTH'}
            </Button>
            <Button
              size="sm"
              variant={audioSource === 'mic' ? 'accent' : 'default'}
              onClick={audioSource === 'mic' ? stopAudio : startMic}
            >
              {audioSource === 'mic' ? '■ MIC' : '● MIC'}
            </Button>
            <Button size="sm" onClick={() => fileInputRef.current?.click()}>
              ↑ FILE
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={handleFileUpload}
            />
          </div>

          <div className="w-px h-6 bg-accent/20" />

          {/* Volume */}
          <div className="w-32">
            <Slider label="VOL" value={volume} onChange={setVolume} />
          </div>

          <div className="w-px h-6 bg-accent/20" />

          {/* Overlay text */}
          <input
            type="text"
            placeholder="OVERLAY TEXT..."
            value={overlayText}
            onChange={(e) => setOverlayText(e.target.value)}
            className="bg-surface border border-accent/30 px-3 py-1.5 text-[10px] font-[family-name:var(--font-mono)] text-primary uppercase tracking-y2k w-48 focus:outline-none focus:border-glow"
          />

          <div className="w-px h-6 bg-accent/20" />

          {/* Toggle controls */}
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" active={effectParams.showCode > 0.5}
              onClick={() => setEffectParams(p => ({ ...p, showCode: p.showCode > 0.5 ? 0 : 1 }))}>
              {'</>'}
            </Button>
            <Button size="sm" variant="ghost" active={showScanlines} onClick={() => setShowScanlines(!showScanlines)}>
              SCAN
            </Button>
            <Button size="sm" variant="ghost" active={showReadouts} onClick={() => setShowReadouts(!showReadouts)}>
              DATA
            </Button>
            <Button size="sm" variant="ghost" active={showWatermark} onClick={() => setShowWatermark(!showWatermark)}>
              WM
            </Button>
          </div>

          <div className="flex-1" />

          {/* Export */}
          <div className="flex gap-1">
            <Button
              size="sm"
              variant={isRecording ? 'accent' : 'default'}
              onClick={handleRecord}
            >
              {isRecording ? '■ STOP REC' : '● REC WEBM'}
            </Button>
            <Button size="sm" onClick={handleExportPNG}>
              ↓ PNG
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
