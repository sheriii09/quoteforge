import * as esbuild from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const commonConfig = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: false,
  external: [
    'electron',
    'electron-updater',
    'better-sqlite3',
    'ffmpeg-static',
    'adm-zip',
  ],
  logLevel: 'info',
};

async function build() {
  await esbuild.build({
    ...commonConfig,
    entryPoints: [path.join(rootDir, 'src/main/main.ts')],
    outfile: path.join(rootDir, 'dist-electron/main.js'),
  });

  await esbuild.build({
    ...commonConfig,
    entryPoints: [path.join(rootDir, 'src/main/preload.ts')],
    outfile: path.join(rootDir, 'dist-electron/preload.js'),
  });
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
