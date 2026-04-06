'use client';

import { useEffect, useState } from 'react';

interface DataReadoutProps {
  label?: string;
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  extras?: Record<string, string>;
}

export default function DataReadout({ label, position = 'top-left', extras }: DataReadoutProps) {
  const [frame, setFrame] = useState(0);
  const [sysLoad, setSysLoad] = useState(47);

  useEffect(() => {
    const interval = setInterval(() => {
      setFrame(f => (f + 1) % 100000);
      setSysLoad(47 + Math.floor(Math.sin(Date.now() / 2000) * 12));
    }, 1000 / 30);
    return () => clearInterval(interval);
  }, []);

  const positionClasses = {
    'top-left': 'top-3 left-3',
    'top-right': 'top-3 right-3 text-right',
    'bottom-left': 'bottom-3 left-3',
    'bottom-right': 'bottom-3 right-3 text-right',
  };

  const defaultContent: Record<string, string[]> = {
    'top-left': [`SYS.LOAD: ${sysLoad}%`, label || 'Y2K.ENGINE.v2.0'],
    'top-right': [`FRM: ${String(frame).padStart(5, '0')}`],
    'bottom-left': [`FREQ: 440Hz`],
    'bottom-right': [new Date().toTimeString().slice(0, 8)],
  };

  const lines = defaultContent[position] || [];

  return (
    <div
      className={`absolute ${positionClasses[position]} z-10 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-y2k text-secondary opacity-50`}
    >
      {lines.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
      {extras &&
        Object.entries(extras).map(([k, v]) => (
          <div key={k}>
            {k}: {v}
          </div>
        ))}
    </div>
  );
}
