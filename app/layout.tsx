import type { Metadata } from 'next';
import { fontVariables } from '@/lib/fonts';
import './globals.css';
import ScanlineOverlay from '@/components/ui/ScanlineOverlay';

export const metadata: Metadata = {
  title: 'Y2K.VIS — Audio Visualizer by BlokBlok Studio',
  description: 'Y2K-aesthetic audio visualizer + Claude Map rhythm game. Built by BlokBlok Studio for @haynes2va.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${fontVariables} h-full`}>
      <body className="min-h-screen bg-background text-foreground overflow-hidden">
        <main className="h-screen relative overflow-hidden">{children}</main>
        <ScanlineOverlay />
      </body>
    </html>
  );
}
