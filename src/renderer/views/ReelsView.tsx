import React, { useEffect, useState } from 'react';
import { Film, FolderOpen, Music, Play, Sparkles, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { renderCardToDataUrl } from '../lib/cardRenderer';

export const ReelsView: React.FC = () => {
  const {
    editorText,
    editorAuthor,
    editorHighlights,
    editorConfig,
    editorQuoteId,
    quotes,
    gallery,
    activeBrand,
    settings,
    refreshAll,
    toast,
  } = useApp();

  const [sourceMode, setSourceMode] = useState<'editor' | 'quotes-batch' | 'gallery-all'>('editor');
  const [sizePreset, setSizePreset] = useState<'1080x1920' | '1080x1080' | '1920x1080'>('1080x1920');
  const [duration, setDuration] = useState(10);
  const [motion, setMotion] = useState<'none' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'parallax'>('zoom-in');
  const [textAnimation, setTextAnimation] = useState<'fade-in' | 'slide-up' | 'blur-in' | 'typewriter' | 'word-reveal' | 'glow-pulse'>('fade-in');
  const [animSpeed, setAnimSpeed] = useState(1);
  const [particles, setParticles] = useState<'none' | 'dust' | 'snow' | 'fireflies' | 'rain' | 'sparkles'>('dust');
  const [particleIntensity, setParticleIntensity] = useState(0.35);

  const [audioPath, setAudioPath] = useState<string | null>(null);
  const [audioStart, setAudioStart] = useState(0);
  const [audioVolume, setAudioVolume] = useState(0.75);
  const [audioFadeIn, setAudioFadeIn] = useState(1);
  const [audioFadeOut, setAudioFadeOut] = useState(1.5);
  const [audioLoop, setAudioLoop] = useState(true);
  const [enableTts, setEnableTts] = useState(false);

  const [batchCount, setBatchCount] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');
  const [lastReelPath, setLastReelPath] = useState<string | null>(null);

  const [w, h] = sizePreset.split('x').map(Number);

  // Live preview render
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cfg = JSON.parse(JSON.stringify(editorConfig));
      cfg.canvasWidth = w;
      cfg.canvasHeight = h;
      cfg.textBlock.width = Math.round(w * 0.8);
      cfg.textBlock.x = Math.round(w * 0.1);
      cfg.textBlock.y = Math.round(h * 0.3);
      cfg.textBlock.height = Math.round(h * 0.4);
      const url = await renderCardToDataUrl({
        quoteText: editorText,
        authorText: editorAuthor,
        highlights: editorHighlights,
        config: cfg,
        brand: activeBrand,
        scale: 0.32,
        format: 'jpg',
      });
      if (!cancelled) setPreviewUrl(url);
    })();
    return () => {
      cancelled = true;
    };
  }, [editorText, editorAuthor, editorHighlights, editorConfig, activeBrand, w, h]);

  useEffect(() => {
    const unsub = api.reel.onProgress((data) => {
      setProgress(data.percent);
      setProgressMsg(data.message);
    });
    return unsub;
  }, []);

  const galleryCards = gallery.filter((g) => g.type === 'card');

  const handleRenderReel = async () => {
    setRendering(true);
    setProgress(2);
    setProgressMsg('Starting FFmpeg...');
    try {
      let lastOut = '';
      let renderedCount = 0;

      if (sourceMode === 'gallery-all') {
        if (galleryCards.length === 0) {
          toast('No exported cards in Gallery to animate', 'warning');
          setRendering(false);
          return;
        }
        for (let i = 0; i < galleryCards.length; i++) {
          const card = galleryCards[i];
          setProgressMsg(`Animating Gallery card ${i + 1} of ${galleryCards.length}...`);
          let bgPng = '';
          let fgPng = '';
          let quoteText = '';

          if (card.projectState) {
            try {
              const parsed = JSON.parse(card.projectState);
              const cfg = JSON.parse(JSON.stringify(parsed.config || editorConfig));
              cfg.canvasWidth = w;
              cfg.canvasHeight = h;
              cfg.textBlock.width = Math.round(w * 0.8);
              cfg.textBlock.x = Math.round(w * 0.1);
              cfg.textBlock.y = Math.round(h * 0.3);
              cfg.textBlock.height = Math.round(h * 0.4);
              quoteText = parsed.text || '';
              bgPng = await renderCardToDataUrl({
                quoteText,
                highlights: parsed.highlights || [],
                config: cfg,
                brand: activeBrand,
                layerMode: 'bg-only',
              });
              fgPng = await renderCardToDataUrl({
                quoteText,
                authorText: parsed.author || '',
                highlights: parsed.highlights || [],
                config: cfg,
                brand: activeBrand,
                layerMode: 'fg-only',
              });
            } catch {}
          }

          if (!bgPng) {
            const cfg = JSON.parse(JSON.stringify(editorConfig));
            cfg.canvasWidth = w;
            cfg.canvasHeight = h;
            cfg.background.filePath = card.filePath;
            cfg.overlays = { ...cfg.overlays, darken: 0, vignette: 0, gradientTop: 0, gradientBottom: 0, lightOverlayOpacity: 0, grain: 0 };
            bgPng = await renderCardToDataUrl({
              quoteText: '',
              highlights: [],
              config: cfg,
              brand: activeBrand,
              layerMode: 'bg-only',
            });
            const emptyCanvas = document.createElement('canvas');
            emptyCanvas.width = w;
            emptyCanvas.height = h;
            fgPng = emptyCanvas.toDataURL('image/png');
          }

          const res = await api.reel.render({
            bgPngBase64: bgPng,
            fgPngBase64: fgPng,
            width: w,
            height: h,
            duration,
            motion,
            textAnimation,
            animSpeed,
            particles,
            particleIntensity,
            audioPath,
            audioStart,
            audioVolume,
            audioFadeIn,
            audioFadeOut,
            audioLoop,
            ttsText: enableTts ? quoteText : '',
            outputFolder: settings?.defaultExportFolder || undefined,
            filename: `reel-gallery-${Date.now()}-${i + 1}.mp4`,
            quoteId: card.quoteId || null,
            projectState: card.projectState || null,
          });
          lastOut = res.outPath;
          renderedCount++;
        }
      } else {
        const targets =
          sourceMode === 'quotes-batch' && batchCount > 1
            ? quotes.slice(0, batchCount)
            : [{ id: editorQuoteId, text: editorText, author: editorAuthor, highlights: editorHighlights }];

        for (let i = 0; i < targets.length; i++) {
          const q = targets[i];
          setProgressMsg(`Rendering reel ${i + 1} of ${targets.length}...`);
          const cfg = JSON.parse(JSON.stringify(editorConfig));
          cfg.canvasWidth = w;
          cfg.canvasHeight = h;
          cfg.textBlock.width = Math.round(w * 0.8);
          cfg.textBlock.x = Math.round(w * 0.1);
          cfg.textBlock.y = Math.round(h * 0.3);
          cfg.textBlock.height = Math.round(h * 0.4);

          const bgPng = await renderCardToDataUrl({
            quoteText: q.text,
            highlights: q.highlights || [],
            config: cfg,
            brand: activeBrand,
            layerMode: 'bg-only',
          });
          const fgPng = await renderCardToDataUrl({
            quoteText: q.text,
            authorText: q.author,
            highlights: q.highlights || [],
            config: cfg,
            brand: activeBrand,
            layerMode: 'fg-only',
          });

          const res = await api.reel.render({
            bgPngBase64: bgPng,
            fgPngBase64: fgPng,
            width: w,
            height: h,
            duration,
            motion,
            textAnimation,
            animSpeed,
            particles,
            particleIntensity,
            audioPath,
            audioStart,
            audioVolume,
            audioFadeIn,
            audioFadeOut,
            audioLoop,
            ttsText: enableTts ? q.text : '',
            outputFolder: settings?.defaultExportFolder || undefined,
            filename: `reel-${Date.now()}-${i + 1}.mp4`,
            quoteId: q.id || null,
            projectState: JSON.stringify({ quoteId: q.id, text: q.text, author: q.author, highlights: q.highlights, config: cfg }),
          });
          lastOut = res.outPath;
          renderedCount++;
        }
      }

      setLastReelPath(lastOut);
      await refreshAll();
      toast(`Rendered ${renderedCount} MP4 reel(s)!`, 'success');
    } catch (err: any) {
      toast(`Reel render failed: ${err?.message || err}`, 'error');
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100 flex items-center gap-2">
            <Film className="w-6 h-6 text-purple-400" /> Reel &amp; Video Maker (Bundled FFmpeg)
          </h1>
          <p className="text-xs text-zinc-400">
            Convert any quote card or batch into animated H.264 MP4 reels with Ken Burns motion, particles, music &amp; TTS.
          </p>
        </div>
        {lastReelPath && (
          <button
            onClick={() => api.gallery.openFileLocation(lastReelPath)}
            className="px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center gap-1.5"
          >
            <FolderOpen className="w-4 h-4 text-gold-400" /> Show Rendered MP4
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Preview */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center p-5 rounded-2xl bg-surface-900 border border-zinc-800">
          <div className="text-xs text-zinc-400 mb-3 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-gold-400" /> Live Composition Preview ({sizePreset})
          </div>
          <div className="relative overflow-hidden rounded-xl border border-zinc-700 shadow-2xl max-h-[460px]">
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Reel preview"
                className="max-h-[440px] object-contain transition-transform duration-1000"
                style={{
                  transform: motion === 'zoom-in' ? 'scale(1.06)' : motion === 'zoom-out' ? 'scale(0.97)' : undefined,
                }}
              />
            )}
          </div>
        </div>

        {/* Controls */}
        <div className="lg:col-span-7 p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-surface-950 border border-zinc-800">
            <div className="sm:col-span-2">
              <label className="text-xs text-zinc-400 block mb-1">Source</label>
              <select
                value={sourceMode}
                onChange={(e) => setSourceMode(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-surface-900 border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="editor">Current Editor Card (1 Reel)</option>
                <option value="gallery-all">Animate All Gallery Cards ({galleryCards.length} Cards)</option>
                <option value="quotes-batch">Batch from Quote Library</option>
              </select>
            </div>
            {sourceMode === 'quotes-batch' && (
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Batch Count</label>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={batchCount}
                  onChange={(e) => setBatchCount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-surface-900 border border-zinc-800 text-xs text-zinc-100"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Resolution</label>
              <select
                value={sizePreset}
                onChange={(e) => setSizePreset(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="1080x1920">1080×1920 (Reel / Shorts / TikTok)</option>
                <option value="1080x1080">1080×1080 (Square)</option>
                <option value="1920x1080">1920×1080 (Landscape)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Duration ({duration}s)</label>
              <input
                type="range"
                min={5}
                max={60}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full accent-gold-500 mt-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Background Motion</label>
              <select
                value={motion}
                onChange={(e) => setMotion(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="zoom-in">Slow Zoom In (Ken Burns)</option>
                <option value="zoom-out">Slow Zoom Out</option>
                <option value="pan-left">Pan Left</option>
                <option value="pan-right">Pan Right</option>
                <option value="parallax">Subtle Parallax</option>
                <option value="none">Static</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Text Animation</label>
              <select
                value={textAnimation}
                onChange={(e) => setTextAnimation(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="fade-in">Fade In</option>
                <option value="slide-up">Slide Up</option>
                <option value="word-reveal">Word-by-Word Reveal</option>
                <option value="typewriter">Typewriter</option>
                <option value="blur-in">Blur In</option>
                <option value="glow-pulse">Gold Glow Pulse</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Particles</label>
              <select
                value={particles}
                onChange={(e) => setParticles(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="none">None</option>
                <option value="dust">Floating Dust</option>
                <option value="fireflies">Fireflies</option>
                <option value="sparkles">Golden Sparkles</option>
                <option value="snow">Soft Snow</option>
                <option value="rain">Rain</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Animation Speed ({animSpeed}x)</label>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={animSpeed}
                onChange={(e) => setAnimSpeed(Number(e.target.value))}
                className="w-full accent-gold-500"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Particle Intensity ({Math.round(particleIntensity * 100)}%)</label>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={particleIntensity}
                onChange={(e) => setParticleIntensity(Number(e.target.value))}
                className="w-full accent-gold-500"
              />
            </div>
          </div>

          {/* Music & TTS */}
          <div className="p-4 rounded-xl bg-surface-950 border border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gold-400 flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5" /> Background Music &amp; Narration
              </span>
              <button
                onClick={async () => {
                  const p = await api.reel.pickAudio();
                  if (p) setAudioPath(p);
                }}
                className="px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200"
              >
                {audioPath ? 'Change Audio' : 'Pick MP3 / WAV'}
              </button>
            </div>
            {audioPath && <div className="text-[11px] text-emerald-300 truncate">Selected: {audioPath}</div>}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="text-[11px] text-zinc-400 block">Trim Start (s)</label>
                <input
                  type="number"
                  min={0}
                  value={audioStart}
                  onChange={(e) => setAudioStart(Number(e.target.value))}
                  className="w-full px-2 py-1 rounded bg-surface-900 border border-zinc-800 text-zinc-100"
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 block">Fade In / Out (s)</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={audioFadeIn}
                    onChange={(e) => setAudioFadeIn(Number(e.target.value))}
                    className="w-1/2 px-2 py-1 rounded bg-surface-900 border border-zinc-800 text-zinc-100"
                  />
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={audioFadeOut}
                    onChange={(e) => setAudioFadeOut(Number(e.target.value))}
                    className="w-1/2 px-2 py-1 rounded bg-surface-900 border border-zinc-800 text-zinc-100"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 block">Volume ({Math.round(audioVolume * 100)}%)</label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioVolume}
                  onChange={(e) => setAudioVolume(Number(e.target.value))}
                  className="w-full accent-gold-500 mt-1"
                />
              </div>
            </div>
            <div className="flex items-center gap-6 text-xs text-zinc-300">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={audioLoop} onChange={(e) => setAudioLoop(e.target.checked)} className="accent-gold-500" />
                Loop Audio
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={enableTts} onChange={(e) => setEnableTts(e.target.checked)} className="accent-gold-500" />
                <Volume2 className="w-3.5 h-3.5 text-gold-400" /> System TTS Voiceover
              </label>
            </div>
          </div>

          {rendering && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-300">
                <span>{progressMsg}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 bg-surface-950 rounded-full overflow-hidden border border-zinc-800">
                <div className="h-full bg-purple-500 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <button
            onClick={handleRenderReel}
            disabled={rendering}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-gold-500 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Play className="w-4 h-4" />
            {rendering
              ? 'Rendering MP4...'
              : sourceMode === 'gallery-all'
              ? `Animate All Gallery Cards (${galleryCards.length} Reels)`
              : sourceMode === 'quotes-batch'
              ? `Render ${batchCount} Batch MP4 Reels`
              : 'Render MP4 Reel'}
          </button>
        </div>
      </div>
    </div>
  );
};
