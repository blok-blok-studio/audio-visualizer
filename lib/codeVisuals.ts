import { Palette } from './colors';

// ─── Real code snippets that scroll through the visualizer ───
// These look like actual website builds — React, CSS, API calls
const CODE_BLOCKS = [
  `import { motion } from 'framer-motion'
import { Canvas } from '@react-three/fiber'

export default function Hero() {
  return (
    <section className="relative h-screen">
      <Canvas camera={{ position: [0, 0, 5] }}>
        <ambientLight intensity={0.5} />
        <mesh rotation={[0.5, 0.5, 0]}>
          <torusKnotGeometry args={[1, 0.3, 128]} />
          <meshStandardMaterial color="#ff00ff" />
        </mesh>
      </Canvas>
      <h1 className="absolute text-7xl font-bold">
        BLOKBLOK STUDIO
      </h1>
    </section>
  )
}`,

  `// API route — /api/projects
export async function GET() {
  const projects = await db.project.findMany({
    where: { status: 'published' },
    include: { client: true, media: true },
    orderBy: { createdAt: 'desc' },
  })

  return Response.json({
    data: projects,
    count: projects.length,
    studio: 'BLOKBLOK',
  })
}`,

  `.hero-section {
  background: linear-gradient(
    135deg,
    #0a0a12 0%,
    #1a0a2e 50%,
    #0a0a12 100%
  );
  display: grid;
  place-items: center;
  min-height: 100vh;
  overflow: hidden;
}

.hero-title {
  font-size: clamp(3rem, 8vw, 8rem);
  background: linear-gradient(
    to right,
    #c0c0ff, #ff00ff, #00ffcc
  );
  -webkit-background-clip: text;
  color: transparent;
  animation: shimmer 3s infinite;
}`,

  `const analyser = audioCtx.createAnalyser()
analyser.fftSize = 2048

const dataArray = new Uint8Array(analyser.frequencyBinCount)

function visualize() {
  requestAnimationFrame(visualize)
  analyser.getByteFrequencyData(dataArray)

  ctx.clearRect(0, 0, canvas.width, canvas.height)

  for (let i = 0; i < dataArray.length; i++) {
    const barHeight = dataArray[i] * 2
    const hue = (i / dataArray.length) * 360
    ctx.fillStyle = \`hsl(\${hue}, 100%, 50%)\`
    ctx.fillRect(i * 3, canvas.height - barHeight,
      2, barHeight)
  }
}`,

  `// Deploying to production...
> next build
✓ Compiled successfully
✓ Collecting page data
✓ Generating static pages (12/12)
✓ Finalizing page optimization

Route (app)            Size
┌ ○ /                  4.2 kB
├ ○ /about             2.1 kB
├ ○ /work              3.8 kB
├ ○ /work/[slug]       1.9 kB
└ ○ /contact           2.4 kB

✓ Build completed in 4.2s
> Deploying to blokblok.studio...
✓ Production deployment live`,

  `export function WebsitePreview({ url }: Props) {
  const [loading, setLoading] = useState(true)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const screenshot = await captureUrl(url)
    const ctx = canvasRef.current?.getContext('2d')
    ctx?.drawImage(screenshot, 0, 0)
    setLoading(false)
  }, [url])

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl overflow-hidden shadow-2xl"
    >
      <canvas ref={canvasRef} />
    </motion.div>
  )
}`,

  `// Real-time collaboration engine
const socket = new WebSocket('wss://api.blokblok.studio/ws')

socket.onmessage = (event) => {
  const { type, payload } = JSON.parse(event.data)

  switch (type) {
    case 'cursor_move':
      updateCursor(payload.userId, payload.position)
      break
    case 'code_change':
      applyDiff(payload.file, payload.diff)
      break
    case 'deploy':
      triggerBuild(payload.branch)
      showNotification('🚀 Deployed by ' + payload.user)
      break
  }
}`,

  `/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        brand: {
          dark: '#0a0a12',
          primary: '#c0c0ff',
          accent: '#ff00ff',
          glow: '#6060dd',
        },
      },
      fontFamily: {
        display: ['Syne', 'sans-serif'],
        mono: ['Share Tech Mono', 'monospace'],
      },
      animation: {
        'float': 'float 6s ease-in-out infinite',
        'glow-pulse': 'glow 2s ease-in-out infinite',
      },
    },
  },
}`,
];

// ─── Terminal-style output lines ───
const TERMINAL_LINES = [
  '$ npm run dev',
  '▲ Next.js 14.2.0',
  '- Local: http://localhost:3000',
  '✓ Ready in 1.2s',
  '○ Compiling /page ...',
  '✓ Compiled in 340ms',
  'GET / 200 in 12ms',
  'GET /api/projects 200 in 45ms',
  '$ git push origin main',
  'Enumerating objects: 42, done.',
  'Writing objects: 100% (42/42)',
  '→ https://blokblok.studio',
  '✓ Deployment complete',
  '$ lighthouse --view',
  'Performance: 98',
  'Accessibility: 100',
  'Best Practices: 100',
  'SEO: 100',
  '$ echo "BLOKBLOK STUDIO"',
  'BLOKBLOK STUDIO',
];

// ─── Scrolling code panel state ───
export interface CodeVisualState {
  currentBlock: number;
  charIndex: number;
  terminalLines: string[];
  terminalIndex: number;
  lastCharTime: number;
  lastTerminalTime: number;
}

export function createCodeVisualState(): CodeVisualState {
  return {
    currentBlock: 0,
    charIndex: 0,
    terminalLines: [],
    terminalIndex: 0,
    lastCharTime: 0,
    lastTerminalTime: 0,
  };
}

/**
 * Draw a "live coding" panel on the left side of the canvas.
 * Code types out character by character, synced to audio energy.
 */
export function drawCodePanel(
  ctx: CanvasRenderingContext2D,
  state: CodeVisualState,
  width: number,
  height: number,
  palette: Palette,
  bassEnergy: number,
  now: number,
  enabled: boolean
) {
  if (!enabled || width < 100 || height < 100) return;

  const panelW = Math.min(width * 0.32, 400);
  const panelX = 16;
  const panelY = height * 0.12;
  const panelH = height * 0.55;

  // Panel background
  ctx.save();
  ctx.fillStyle = palette.bg + 'dd';
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeStyle = palette.accent + '40';
  ctx.lineWidth = 1;
  ctx.strokeRect(panelX, panelY, panelW, panelH);

  // Title bar
  ctx.fillStyle = palette.accent + '20';
  ctx.fillRect(panelX, panelY, panelW, 18);
  ctx.font = '8px "Share Tech Mono", monospace';
  ctx.fillStyle = palette.muted;
  ctx.textAlign = 'left';
  ctx.fillText('  ● ● ●  blokblok.ts', panelX + 6, panelY + 12);

  // Typing speed scales with audio energy — more bass = faster coding
  const typingSpeed = bassEnergy > 0.1 ? 15 : 60; // ms per char
  if (now - state.lastCharTime > typingSpeed) {
    state.lastCharTime = now;
    state.charIndex++;
    const block = CODE_BLOCKS[state.currentBlock % CODE_BLOCKS.length];
    if (state.charIndex >= block.length) {
      state.charIndex = 0;
      state.currentBlock++;
    }
  }

  // Render current code block
  const block = CODE_BLOCKS[state.currentBlock % CODE_BLOCKS.length];
  const visibleText = block.slice(0, state.charIndex);
  const lines = visibleText.split('\n');

  const lineHeight = 12;
  const codeX = panelX + 10;
  const codeY = panelY + 32;
  const maxLines = Math.floor((panelH - 40) / lineHeight);

  // Only show last N lines if we've typed more
  const startLine = Math.max(0, lines.length - maxLines);
  const visibleLines = lines.slice(startLine);

  ctx.font = '10px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';

  for (let i = 0; i < visibleLines.length; i++) {
    const line = visibleLines[i];
    const y = codeY + i * lineHeight;
    if (y > panelY + panelH - 10) break;

    // Line number
    ctx.fillStyle = palette.muted + '60';
    ctx.fillText(`${(startLine + i + 1).toString().padStart(3)}`, codeX, y);

    // Syntax highlighting (simple keyword coloring)
    const colored = highlightLine(line, palette);
    let xOffset = codeX + 30;
    for (const { text, color } of colored) {
      ctx.fillStyle = color;
      ctx.fillText(text, xOffset, y);
      xOffset += ctx.measureText(text).width;
    }
  }

  // Blinking cursor
  if (Math.floor(now / 400) % 2 === 0) {
    const lastLine = visibleLines[visibleLines.length - 1] || '';
    const cursorX = codeX + 30 + ctx.measureText(lastLine).width;
    const cursorY = codeY + (visibleLines.length - 1) * lineHeight;
    ctx.fillStyle = palette.primary;
    ctx.fillRect(cursorX, cursorY - 9, 6, 11);
  }

  ctx.restore();
}

/**
 * Draw a terminal output panel on the right side.
 */
export function drawTerminalPanel(
  ctx: CanvasRenderingContext2D,
  state: CodeVisualState,
  width: number,
  height: number,
  palette: Palette,
  bassEnergy: number,
  now: number,
  enabled: boolean
) {
  if (!enabled || width < 100 || height < 100) return;

  const panelW = Math.min(width * 0.28, 320);
  const panelX = width - panelW - 16;
  const panelY = height * 0.55;
  const panelH = height * 0.32;

  // Panel background
  ctx.save();
  ctx.fillStyle = '#000000dd';
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeStyle = palette.accent + '30';
  ctx.lineWidth = 1;
  ctx.strokeRect(panelX, panelY, panelW, panelH);

  // Title bar
  ctx.fillStyle = palette.accent + '15';
  ctx.fillRect(panelX, panelY, panelW, 16);
  ctx.font = '8px "Share Tech Mono", monospace';
  ctx.fillStyle = palette.muted;
  ctx.textAlign = 'left';
  ctx.fillText('  TERMINAL', panelX + 6, panelY + 11);

  // Add new terminal lines on bass hits
  const termInterval = bassEnergy > 0.2 ? 300 : 800;
  if (now - state.lastTerminalTime > termInterval) {
    state.lastTerminalTime = now;
    state.terminalLines.push(TERMINAL_LINES[state.terminalIndex % TERMINAL_LINES.length]);
    state.terminalIndex++;
    if (state.terminalLines.length > 15) state.terminalLines.shift();
  }

  // Render terminal lines
  const lineHeight = 12;
  const textX = panelX + 8;
  const textY = panelY + 28;

  ctx.font = '9px "Share Tech Mono", monospace';
  for (let i = 0; i < state.terminalLines.length; i++) {
    const y = textY + i * lineHeight;
    if (y > panelY + panelH - 6) break;

    const line = state.terminalLines[i];
    if (line.startsWith('$')) {
      ctx.fillStyle = palette.primary;
    } else if (line.startsWith('✓') || line.startsWith('→')) {
      ctx.fillStyle = '#00ff88';
    } else if (line.startsWith('>')) {
      ctx.fillStyle = palette.glow;
    } else {
      ctx.fillStyle = palette.muted;
    }
    ctx.globalAlpha = 0.7;
    ctx.fillText(line, textX, y);
  }

  ctx.restore();
}

// ─── Simple syntax highlighting ───
function highlightLine(line: string, palette: Palette): { text: string; color: string }[] {
  const results: { text: string; color: string }[] = [];
  const keywords = /\b(import|export|from|const|let|var|function|return|async|await|if|else|switch|case|break|new|type|interface|default)\b/g;
  const strings = /(["'`])(?:(?!\1).)*\1/g;
  const comments = /\/\/.*/g;
  const numbers = /\b\d+\.?\d*\b/g;

  // Simple approach: color the whole line by first match
  if (line.match(comments)) {
    return [{ text: line, color: palette.muted + '80' }];
  }

  let lastIndex = 0;
  const tokens: { start: number; end: number; color: string }[] = [];

  // Find keywords
  let match;
  const keywordRegex = /\b(import|export|from|const|let|var|function|return|async|await|if|else|switch|case|break|new|type|interface|default|module)\b/g;
  while ((match = keywordRegex.exec(line)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: palette.primary });
  }

  // Find strings
  const stringRegex = /(["'`])(?:(?!\1).)*\1/g;
  while ((match = stringRegex.exec(line)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: palette.glow });
  }

  // Sort tokens by start position
  tokens.sort((a, b) => a.start - b.start);

  // Build result, filling gaps with default color
  for (const token of tokens) {
    if (token.start > lastIndex) {
      results.push({ text: line.slice(lastIndex, token.start), color: palette.secondary + 'cc' });
    }
    results.push({ text: line.slice(token.start, token.end), color: token.color });
    lastIndex = token.end;
  }
  if (lastIndex < line.length) {
    results.push({ text: line.slice(lastIndex), color: palette.secondary + 'cc' });
  }

  if (results.length === 0) {
    return [{ text: line, color: palette.secondary + 'cc' }];
  }

  return results;
}
