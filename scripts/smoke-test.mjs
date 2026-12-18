import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function runSmoke() {
  const electronExe =
    process.platform === 'win32'
      ? path.join(rootDir, 'node_modules', 'electron', 'dist', 'electron.exe')
      : path.join(rootDir, 'node_modules', 'electron', 'dist', 'electron');

  if (!fs.existsSync(electronExe)) {
    throw new Error(`Electron executable not found at ${electronExe}`);
  }

  const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'quoteforge-smoke-'));
  console.log('[Smoke] Launching Electron with temp userData:', tmpUserData);

  const exitCode = await new Promise((resolve) => {
    const child = spawn(electronExe, ['.', `--user-data-dir=${tmpUserData}`], {
      cwd: rootDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        QF_SMOKE_TEST: '1',
      },
    });
    child.on('close', (code) => resolve(code ?? 1));
  });

  try {
    fs.rmSync(tmpUserData, { recursive: true, force: true });
  } catch {}

  if (exitCode !== 0) {
    process.exit(exitCode);
  }
  console.log('[Smoke] All smoke checks PASSED!');
}

runSmoke().catch((err) => {
  console.error(err);
  process.exit(1);
});
