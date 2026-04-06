import { Press_Start_2P, VT323, Orbitron, Share_Tech_Mono, Silkscreen, Syne, Outfit } from 'next/font/google';

export const pressStart2P = Press_Start_2P({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-pixel',
  display: 'swap',
});

export const vt323 = VT323({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-vt',
  display: 'swap',
});

export const orbitron = Orbitron({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

export const shareTechMono = Share_Tech_Mono({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const silkscreen = Silkscreen({
  weight: ['400', '700'],
  subsets: ['latin'],
  variable: '--font-silk',
  display: 'swap',
});

export const syne = Syne({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
});

export const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
  display: 'swap',
});

export const fontVariables = [
  pressStart2P.variable,
  vt323.variable,
  orbitron.variable,
  shareTechMono.variable,
  silkscreen.variable,
  syne.variable,
  outfit.variable,
].join(' ');
