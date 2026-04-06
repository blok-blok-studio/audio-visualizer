'use client';

import { PaletteName, palettes } from '@/lib/colors';

interface ColorPickerProps {
  active: PaletteName;
  onChange: (name: PaletteName) => void;
}

export default function ColorPicker({ active, onChange }: ColorPickerProps) {
  return (
    <div className="flex gap-2">
      {(Object.keys(palettes) as PaletteName[]).map((name) => {
        const p = palettes[name];
        const isActive = active === name;
        return (
          <button
            key={name}
            onClick={() => onChange(name)}
            className={`flex items-center gap-1.5 px-2 py-1 text-[9px] font-[family-name:var(--font-mono)] uppercase tracking-y2k-wide border transition-all
              ${isActive
                ? 'border-glow bg-accent/20 shadow-[0_0_10px_var(--glow)]'
                : 'border-accent/30 bg-transparent hover:border-accent/60'
              }`}
            style={isActive ? { '--glow': p.glow, '--accent': p.accent } as React.CSSProperties : undefined}
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ background: p.primary, boxShadow: `0 0 6px ${p.glow}` }}
            />
            <span style={{ color: isActive ? p.primary : undefined }}>{p.label}</span>
          </button>
        );
      })}
    </div>
  );
}
