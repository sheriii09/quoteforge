import { spawn } from 'child_process';
import { createServer } from 'vite';
import * as esbuild from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function start() {
  // Build electron main & preload first
  await esbuild.build({
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    sourcemap: true,
    external: ['electron', 'electron-updater', 'better-sqlite3', 'ffmpeg-static', 'adm-zip'],
    entryPoints: [
      path.join(rootDir, 'src/main/main.ts'),
      path.join(rootDir, 'src/main/preload.ts'),
    ],
    outdir: path.join(rootDir, 'dist-electron'),
  });

  // Start Vite dev server
  const server = await createServer({
    configFile: path.join(rootDir, 'vite.config.ts'),
  });
  await server.listen();
  const port = server.config.server.port || 5173;
  const devUrl = `http://localhost:${port}`;
  console.log(`[QuoteForge] Vite dev server running at ${devUrl}`);

  // Launch Electron
  const electronExe = process.platform === 'win32'
    ? path.join(rootDir, 'node_modules', '.bin', 'electron.cmd')
    : path.join(rootDir, 'node_modules', '.bin', 'electron');

  const child = spawn(electronExe, ['.'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      VITE_DEV_SERVER_URL: devUrl,
      NODE_ENV: 'development',
    },
  });

  child.on('close', (code) => {
    server.close();
    process.exit(code ?? 0);
  });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
