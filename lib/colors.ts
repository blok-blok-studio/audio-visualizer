export type PaletteName = 'chrome' | 'cyber' | 'plasma' | 'ice';

export interface Palette {
  name: PaletteName;
  label: string;
  bg: string;
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  muted: string;
}

export const palettes: Record<PaletteName, Palette> = {
  chrome: {
    name: 'chrome',
    label: 'CHROME',
    bg: '#0a0a12',
    primary: '#c0c0ff',
    secondary: '#8080cc',
    accent: '#4040aa',
    glow: '#6060dd',
    muted: '#555580',
  },
  cyber: {
    name: 'cyber',
    label: 'CYBER',
    bg: '#0a0a0a',
    primary: '#ff00ff',
    secondary: '#ff44aa',
    accent: '#cc00cc',
    glow: '#ff66cc',
    muted: '#884488',
  },
  plasma: {
    name: 'plasma',
    label: 'PLASMA',
    bg: '#0a1210',
    primary: '#00ffcc',
    secondary: '#00ccaa',
    accent: '#00ff88',
    glow: '#44ffdd',
    muted: '#336655',
  },
  ice: {
    name: 'ice',
    label: 'ICE',
    bg: '#080a12',
    primary: '#44ccff',
    secondary: '#0088ff',
    accent: '#66ddff',
    glow: '#88eeff',
    muted: '#335566',
  },
};

export function applyPalette(palette: Palette) {
  const root = document.documentElement;
  root.style.setProperty('--bg', palette.bg);
  root.style.setProperty('--fg', palette.primary);
  root.style.setProperty('--primary', palette.primary);
  root.style.setProperty('--secondary', palette.secondary);
  root.style.setProperty('--accent', palette.accent);
  root.style.setProperty('--glow', palette.glow);
}
