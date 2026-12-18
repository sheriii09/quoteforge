import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import ffmpegStatic from 'ffmpeg-static';
import { getAppPaths } from './paths';

export function getFfmpegPath(): string {
  const raw = ffmpegStatic || '';
  // When packaged with electron-builder asarUnpack, replace app.asar with app.asar.unpacked
  return raw.replace('app.asar', 'app.asar.unpacked');
}

export interface ReelRenderOptions {
  bgPngBase64: string;
  fgPngBase64: string;
  width: number;
  height: number;
  duration: number;
  motion: 'none' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'parallax';
  textAnimation: 'none' | 'fade-in' | 'slide-up' | 'blur-in' | 'typewriter' | 'word-reveal' | 'glow-pulse';
  animSpeed: number; // 0.5 to 2.0
  particles: 'none' | 'dust' | 'snow' | 'fireflies' | 'rain' | 'sparkles';
  particleIntensity: number; // 0.1 to 1.0
  audioPath?: string | null;
  audioStart?: number;
  audioVolume?: number;
  audioFadeIn?: number;
  audioFadeOut?: number;
  audioLoop?: boolean;
  ttsText?: string;
  outputPath: string;
  onProgress?: (percent: number, message: string) => void;
}

function generateTtsWav(text: string, outWav: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!text.trim() || process.platform !== 'win32') {
      resolve(false);
      return;
    }
    const safeText = text.replace(/'/g, "''").replace(/[\r\n]+/g, ' ');
    const safeOut = outWav.replace(/'/g, "''");
    const psScript = `
      Add-Type -AssemblyName System.Speech;
      $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer;
      $synth.Rate = -1;
      $synth.SetOutputToWaveFile('${safeOut}');
      $synth.Speak('${safeText}');
      $synth.Dispose();
    `;
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      windowsHide: true,
    });
    child.on('close', (code) => {
      resolve(code === 0 && fs.existsSync(outWav));
    });
    child.on('error', () => resolve(false));
  });
}

export async function renderReelVideo(opts: ReelRenderOptions): Promise<string> {
  const ffmpeg = getFfmpegPath();
  if (!ffmpeg || !fs.existsSync(ffmpeg)) {
    throw new Error(`FFmpeg binary not found at ${ffmpeg}`);
  }

  const { tempDir } = getAppPaths();
  const jobId = `reel-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const bgPath = path.join(tempDir, `${jobId}-bg.png`);
  const fgPath = path.join(tempDir, `${jobId}-fg.png`);
  const ttsPath = path.join(tempDir, `${jobId}-tts.wav`);

  const writeBase64Png = (b64: string, dest: string) => {
    const clean = b64.replace(/^data:image\/\w+;base64,/, '');
    fs.writeFileSync(dest, Buffer.from(clean, 'base64'));
  };

  writeBase64Png(opts.bgPngBase64, bgPath);
  writeBase64Png(opts.fgPngBase64, fgPath);

  const outDir = path.dirname(opts.outputPath);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  opts.onProgress?.(5, 'Preparing layers...');

  let hasTts = false;
  if (opts.ttsText && opts.ttsText.trim()) {
    opts.onProgress?.(10, 'Synthesizing voiceover...');
    hasTts = await generateTtsWav(opts.ttsText, ttsPath);
  }

  const fps = 24;
  const totalFrames = Math.max(24, Math.round(opts.duration * fps));
  const w = opts.width;
  const h = opts.height;

  // Build zoompan filter for background motion
  let bgFilter = `[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;
  if (opts.motion === 'zoom-in') {
    bgFilter = `[0:v]scale=${w * 2}:${h * 2},zoompan=z='min(zoom+0.0008,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${w}x${h}:fps=${fps}`;
  } else if (opts.motion === 'zoom-out') {
    bgFilter = `[0:v]scale=${w * 2}:${h * 2},zoompan=z='if(lte(zoom,1.0),1.18,max(1.001,zoom-0.0008))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${w}x${h}:fps=${fps}`;
  } else if (opts.motion === 'pan-left') {
    bgFilter = `[0:v]scale=${Math.round(w * 1.2)}:${Math.round(h * 1.2)},zoompan=z='1.12':x='(iw-iw/zoom)*(1-on/${totalFrames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${w}x${h}:fps=${fps}`;
  } else if (opts.motion === 'pan-right' || opts.motion === 'parallax') {
    bgFilter = `[0:v]scale=${Math.round(w * 1.2)}:${Math.round(h * 1.2)},zoompan=z='1.12':x='(iw-iw/zoom)*(on/${totalFrames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${w}x${h}:fps=${fps}`;
  }

  // Foreground animation
  const animDur = Math.max(0.5, Math.min(opts.duration * 0.6, 1.8 / (opts.animSpeed || 1)));
  let fgFilter = `[1:v]format=rgba,scale=${w}:${h}`;
  if (opts.textAnimation === 'fade-in' || opts.textAnimation === 'word-reveal' || opts.textAnimation === 'typewriter') {
    fgFilter += `,fade=t=in:st=0.2:d=${animDur.toFixed(2)}:alpha=1`;
  } else if (opts.textAnimation === 'blur-in') {
    fgFilter += `,fade=t=in:st=0.1:d=${animDur.toFixed(2)}:alpha=1`;
  } else if (opts.textAnimation === 'glow-pulse') {
    fgFilter += `,fade=t=in:st=0.1:d=0.8:alpha=1`;
  }

  // Overlay expression (slide-up moves y from +60 to 0)
  let overlayExpr = `overlay=0:0`;
  if (opts.textAnimation === 'slide-up') {
    overlayExpr = `overlay=0:'if(lt(t,${animDur.toFixed(2)}), 60*(1-t/${animDur.toFixed(2)}), 0)'`;
  }

  const filterParts: string[] = [
    `${bgFilter}[bg]`,
    `${fgFilter}[fg]`,
    `[bg][fg]${overlayExpr}:shortest=1[comp]`,
  ];

  let finalVideoLabel = 'comp';

  // Subtle particle simulation (kept lightweight so H.264 file size stays small)
  if (opts.particles !== 'none') {
    const intensity = Math.min(4, Math.max(1, Math.round((opts.particleIntensity || 0.35) * 6)));
    filterParts.push(`[${finalVideoLabel}]noise=alls=${intensity}:allf=u[vout]`);
    finalVideoLabel = 'vout';
  }

  const args: string[] = [
    '-y',
    '-loop', '1', '-t', String(opts.duration), '-i', bgPath,
    '-loop', '1', '-t', String(opts.duration), '-i', fgPath,
  ];

  const hasMusic = Boolean(opts.audioPath && fs.existsSync(opts.audioPath));
  let musicIdx = -1;
  let ttsIdx = -1;
  let nextIdx = 2;

  if (hasMusic && opts.audioPath) {
    musicIdx = nextIdx++;
    if (opts.audioLoop) {
      args.push('-stream_loop', '-1');
    }
    if (opts.audioStart && opts.audioStart > 0) {
      args.push('-ss', String(opts.audioStart));
    }
    args.push('-t', String(opts.duration), '-i', opts.audioPath);
  }

  if (hasTts) {
    ttsIdx = nextIdx++;
    args.push('-i', ttsPath);
  }

  const audioFilters: string[] = [];
  let audioMap = '';

  if (hasMusic && hasTts) {
    const vol = opts.audioVolume ?? 0.65;
    const fi = opts.audioFadeIn ?? 1;
    const fo = opts.audioFadeOut ?? 1.5;
    const fadeOutStart = Math.max(0, opts.duration - fo);
    audioFilters.push(
      `[${musicIdx}:a]volume=${vol},afade=t=in:st=0:d=${fi},afade=t=out:st=${fadeOutStart}:d=${fo}[amus]`,
      `[${ttsIdx}:a]volume=1.0[atts]`,
      `[amus][atts]amix=inputs=2:duration=first:dropout_transition=2[aout]`
    );
    audioMap = '[aout]';
  } else if (hasMusic) {
    const vol = opts.audioVolume ?? 0.8;
    const fi = opts.audioFadeIn ?? 1;
    const fo = opts.audioFadeOut ?? 1.5;
    const fadeOutStart = Math.max(0, opts.duration - fo);
    audioFilters.push(
      `[${musicIdx}:a]volume=${vol},afade=t=in:st=0:d=${fi},afade=t=out:st=${fadeOutStart}:d=${fo}[aout]`
    );
    audioMap = '[aout]';
  } else if (hasTts) {
    audioFilters.push(`[${ttsIdx}:a]volume=1.0[aout]`);
    audioMap = '[aout]';
  }

  const fullFilter = [...filterParts, ...audioFilters].join(';');
  args.push('-filter_complex', fullFilter, '-map', `[${finalVideoLabel}]`);
  if (audioMap) {
    args.push('-map', audioMap, '-c:a', 'aac', '-b:a', '128k');
  }

  args.push(
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-preset', 'faster',
    '-crf', '26',
    '-maxrate', '1800k',
    '-bufsize', '3600k',
    '-r', String(fps),
    '-t', String(opts.duration),
    '-movflags', '+faststart',
    opts.outputPath
  );

  opts.onProgress?.(20, 'Rendering MP4 video...');

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(ffmpeg, args, { windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      const str = chunk.toString();
      stderr += str;
      const m = str.match(/time=(\d+):(\d+):(\d+\.\d+)/);
      if (m) {
        const secs = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
        const pct = Math.min(98, Math.max(20, Math.round(20 + (secs / opts.duration) * 78)));
        opts.onProgress?.(pct, `Encoding ${secs.toFixed(1)}s / ${opts.duration}s`);
      }
    });
    proc.on('close', (code) => {
      // Cleanup temp files
      for (const f of [bgPath, fgPath, ttsPath]) {
        if (fs.existsSync(f)) {
          try { fs.unlinkSync(f); } catch {}
        }
      }
      if (code === 0) {
        opts.onProgress?.(100, 'Reel exported!');
        resolve();
      } else {
        reject(new Error(`FFmpeg failed (code ${code}): ${stderr.slice(-400)}`));
      }
    });
    proc.on('error', reject);
  });

  return opts.outputPath;
}
