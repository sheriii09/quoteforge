import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FolderOpen,
  Pause,
  Play,
  RotateCcw,
  Square,
  XCircle,
} from 'lucide-react';
import { CANVAS_PRESETS, QUOTE_CATEGORIES } from '../../shared/constants';
import { formatBatchFilename } from '../../shared/utils';
import { useApp } from '../context/AppContext';
import { api, assetUrl } from '../lib/api';
import { renderCardToDataUrl } from '../lib/cardRenderer';

interface JobStatus {
  index: number;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  error?: string;
}

export const BatchView: React.FC = () => {
  const {
    quotes,
    templates,
    backgrounds,
    activeBrand,
    settings,
    batchSelectedQuoteIds,
    refreshAll,
    toast,
  } = useApp();

  const [sourceMode, setSourceMode] = useState<'selected' | 'unused' | 'tag' | 'paste'>(
    batchSelectedQuoteIds.length > 0 ? 'selected' : 'unused'
  );
  const [filterTag, setFilterTag] = useState(QUOTE_CATEGORIES[0]);
  const [maxQuotes, setMaxQuotes] = useState(5);
  const [pastedText, setPastedText] = useState('');

  const [templateId, setTemplateId] = useState(templates[0]?.id || 'tpl-dark-gold');
  const [randomizeTemplates, setRandomizeTemplates] = useState(false);
  const [bgRule, setBgRule] = useState<'single' | 'random-collection' | 'ai-unique'>('random-collection');
  const [bgCollection, setBgCollection] = useState('All');
  const [singleBgId, setSingleBgId] = useState(backgrounds[0]?.id || '');

  const [selectedSizes, setSelectedSizes] = useState<string[]>(['ig-portrait']);
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp'>('png');
  const [quality, setQuality] = useState(0.92);
  const [scale, setScale] = useState<1 | 2>(1);

  const [outputFolder, setOutputFolder] = useState(settings?.defaultExportFolder || '');
  const [namingPattern, setNamingPattern] = useState(settings?.namingPattern || '{date}_{index}_{first-words}');
  const [subfolderBy, setSubfolderBy] = useState<'none' | 'date' | 'tag'>('date');
  const [exportCaptionsFile, setExportCaptionsFile] = useState(true);

  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [jobs, setJobs] = useState<JobStatus[]>([]);
  const [lastOutputDir, setLastOutputDir] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  const pausedRef = useRef(false);
  const cancelRef = useRef(false);

  const targetQuotes = useMemo(() => {
    if (sourceMode === 'selected') {
      const set = new Set(batchSelectedQuoteIds);
      const picked = quotes.filter((q) => set.has(q.id));
      return picked.length > 0 ? picked : quotes.slice(0, maxQuotes);
    }
    if (sourceMode === 'unused') {
      return quotes.filter((q) => q.status === 'unused').slice(0, maxQuotes);
    }
    if (sourceMode === 'tag') {
      return quotes.filter((q) => q.tags.includes(filterTag) || q.category === filterTag).slice(0, maxQuotes);
    }
    return pastedText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((text, idx) => ({
        id: '',
        text,
        author: '',
        language: 'English' as const,
        category: 'Batch',
        tags: ['Batch'],
        favorite: false,
        status: 'unused' as const,
        highlights: [],
        caption: '',
        hashtags: '',
        createdAt: '',
        updatedAt: String(idx),
      }));
  }, [sourceMode, batchSelectedQuoteIds, quotes, maxQuotes, filterTag, pastedText]);

  const bgCollections = useMemo(() => {
    const s = new Set<string>(['All']);
    for (const b of backgrounds) s.add(b.folder || 'General');
    return Array.from(s);
  }, [backgrounds]);

  // Live preview of the selected style + background + first quote
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const tpl = templates.find((t) => t.id === templateId) || templates[0];
      if (!tpl) return;
      const preset = CANVAS_PRESETS.find((p) => p.id === selectedSizes[0]) || CANVAS_PRESETS[1];
      const cfg = JSON.parse(JSON.stringify(tpl.config));
      cfg.canvasWidth = preset.width;
      cfg.canvasHeight = preset.height;
      cfg.textBlock.width = Math.round(preset.width * 0.8);
      cfg.textBlock.x = Math.round(preset.width * 0.1);
      cfg.textBlock.y = Math.round(preset.height * 0.3);
      cfg.textBlock.height = Math.round(preset.height * 0.4);

      if (bgRule === 'single') {
        const b = backgrounds.find((x) => x.id === singleBgId);
        if (b) {
          cfg.background.id = b.id;
          cfg.background.filePath = b.filePath;
        }
      } else if (bgRule === 'random-collection' && bgCollection !== 'All') {
        const pool = backgrounds.filter((b) => b.folder === bgCollection);
        if (pool[0]) {
          cfg.background.id = pool[0].id;
          cfg.background.filePath = pool[0].filePath;
        }
      }

      const sampleQuote = targetQuotes[0];
      const url = await renderCardToDataUrl({
        quoteText: sampleQuote?.text || 'Pure soul always wins in the end.',
        authorText: sampleQuote?.author || '',
        highlights: sampleQuote?.highlights?.length
          ? sampleQuote.highlights
          : [{ id: 'p', start: 0, end: 9, color: cfg.decorations?.color || '#E5B84B', bold: true }],
        config: cfg,
        brand: activeBrand,
        scale: 0.28,
        format: 'jpg',
        quality: 0.8,
      });
      if (!cancelled) setPreviewUrl(url);
    })();
    return () => {
      cancelled = true;
    };
  }, [templateId, bgRule, bgCollection, singleBgId, selectedSizes, targetQuotes, templates, backgrounds, activeBrand]);

  const runBatch = async (onlyFailed = false) => {
    if (targetQuotes.length === 0) {
      toast('No quotes selected for batch export', 'warning');
      return;
    }

    setRunning(true);
    setPaused(false);
    pausedRef.current = false;
    cancelRef.current = false;

    const appInfo = await api.system.getAppInfo();
    const baseOut = outputFolder || settings?.defaultExportFolder || appInfo.paths.exportsDir;
    const dateStr = new Date().toISOString().slice(0, 10);

    const flatTasks: Array<{ qIdx: number; sizeId: string }> = [];
    for (let qi = 0; qi < targetQuotes.length; qi++) {
      for (const sizeId of selectedSizes) {
        flatTasks.push({ qIdx: qi, sizeId });
      }
    }

    if (!onlyFailed) {
      setJobs(
        flatTasks.map((t, i) => ({
          index: i,
          label: `${targetQuotes[t.qIdx].text.slice(0, 38)}... (${t.sizeId})`,
          status: 'pending',
        }))
      );
    }

    const bgPool =
      bgCollection === 'All' ? backgrounds : backgrounds.filter((b) => b.folder === bgCollection);
    const validBgPool = bgPool.length > 0 ? bgPool : backgrounds;

    let lastBgId = '';
    const csvRows = ['index,quote,caption,hashtags'];

    for (let i = 0; i < flatTasks.length; i++) {
      if (cancelRef.current) break;
      while (pausedRef.current && !cancelRef.current) {
        await new Promise((r) => setTimeout(r, 200));
      }
      if (cancelRef.current) break;

      if (onlyFailed && jobs[i]?.status !== 'error') continue;

      setJobs((prev) => prev.map((j, idx) => (idx === i ? { ...j, status: 'running' } : j)));

      try {
        const { qIdx, sizeId } = flatTasks[i];
        const q = targetQuotes[qIdx];
        const tpl = randomizeTemplates
          ? templates[i % templates.length]
          : templates.find((t) => t.id === templateId) || templates[0];
        const preset = CANVAS_PRESETS.find((p) => p.id === sizeId) || CANVAS_PRESETS[1];

        const cfg = JSON.parse(JSON.stringify(tpl.config));
        cfg.canvasWidth = preset.width;
        cfg.canvasHeight = preset.height;
        cfg.textBlock.width = Math.round(preset.width * 0.8);
        cfg.textBlock.x = Math.round(preset.width * 0.1);
        cfg.textBlock.y = Math.round(preset.height * 0.3);
        cfg.textBlock.height = Math.round(preset.height * 0.4);

        if (bgRule === 'single') {
          const b = backgrounds.find((x) => x.id === singleBgId) || validBgPool[0];
          if (b) {
            cfg.background.id = b.id;
            cfg.background.filePath = b.filePath;
          }
        } else if (bgRule === 'ai-unique') {
          try {
            const gen = await api.ai.generateBackground({
              prompt: `dark moody aesthetic minimal background matching quote mood: ${q.text.slice(0, 60)}`,
              aspectRatio: preset.height > preset.width ? '4:5' : '1:1',
              count: 1,
              emptyCenter: true,
              variant: 'dark moody',
            });
            if (gen[0]) {
              cfg.background.id = gen[0].id;
              cfg.background.filePath = gen[0].filePath;
            }
          } catch {
            // fallback to random
            const b = validBgPool[i % validBgPool.length];
            if (b) {
              cfg.background.id = b.id;
              cfg.background.filePath = b.filePath;
            }
          }
        } else {
          // Random from collection avoiding consecutive repeat
          const candidates = validBgPool.filter((b) => b.id !== lastBgId);
          const pick = (candidates.length > 0 ? candidates : validBgPool)[
            Math.floor(Math.random() * (candidates.length || validBgPool.length))
          ];
          if (pick) {
            lastBgId = pick.id;
            cfg.background.id = pick.id;
            cfg.background.filePath = pick.filePath;
          }
        }

        const dataUrl = await renderCardToDataUrl({
          quoteText: q.text,
          authorText: q.author,
          highlights: q.highlights || [],
          config: cfg,
          brand: activeBrand,
          scale,
          format,
          quality,
        });

        let subDir = baseOut;
        if (subfolderBy === 'date') subDir = `${baseOut}/${dateStr}`;
        if (subfolderBy === 'tag') subDir = `${baseOut}/${q.category || 'General'}`;
        setLastOutputDir(subDir);

        const filename = formatBatchFilename(namingPattern, {
          date: dateStr,
          index: i + 1,
          text: q.text,
          tag: q.category,
          size: `${preset.width}x${preset.height}`,
        });

        await api.gallery.saveCardExport({
          dataUrl,
          outputFolder: subDir,
          filename,
          format,
          quoteId: q.id || null,
          templateId: tpl.id,
          width: preset.width * scale,
          height: preset.height * scale,
          tags: q.tags,
          projectState: JSON.stringify({ quoteId: q.id, text: q.text, author: q.author, highlights: q.highlights, config: cfg }),
        });

        csvRows.push(`${i + 1},"${q.text.replace(/"/g, '""')}","${(q.caption || '').replace(/"/g, '""')}","${q.hashtags || ''}"`);

        setJobs((prev) => prev.map((j, idx) => (idx === i ? { ...j, status: 'done' } : j)));
      } catch (err: any) {
        setJobs((prev) =>
          prev.map((j, idx) => (idx === i ? { ...j, status: 'error', error: err?.message || 'Failed' } : j))
        );
      }
    }

    if (exportCaptionsFile && lastOutputDir) {
      await api.system.writeTextFile(`${lastOutputDir}/batch-captions.csv`, csvRows.join('\n'));
    }

    await refreshAll();
    setRunning(false);
    toast('Batch export finished!', 'success');
  };

  const doneCount = jobs.filter((j) => j.status === 'done').length;
  const errCount = jobs.filter((j) => j.status === 'error').length;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Batch Export</h1>
          <p className="text-xs text-zinc-400">
            Render multiple quotes into cards across sizes &amp; templates in the background.
          </p>
        </div>
        {lastOutputDir && (
          <button
            onClick={() => api.system.openPath(lastOutputDir)}
            className="px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center gap-1.5"
          >
            <FolderOpen className="w-4 h-4 text-gold-400" /> Open Output Folder
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Source Quotes */}
        <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
          <h3 className="text-sm font-semibold text-gold-400">1. Select Quotes ({targetQuotes.length})</h3>
          <select
            value={sourceMode}
            onChange={(e) => setSourceMode(e.target.value as any)}
            className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
          >
            <option value="unused">Unused Quotes from Library</option>
            <option value="selected">Selected from Library ({batchSelectedQuoteIds.length})</option>
            <option value="tag">By Category / Tag</option>
            <option value="paste">Paste Lines</option>
          </select>

          {sourceMode === 'tag' && (
            <select
              value={filterTag}
              onChange={(e) => setFilterTag(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              {QUOTE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}

          {sourceMode === 'paste' ? (
            <textarea
              rows={5}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="One quote per line..."
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          ) : (
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Max Quotes</label>
              <input
                type="number"
                min={1}
                max={200}
                value={maxQuotes}
                onChange={(e) => setMaxQuotes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
            </div>
          )}
        </div>

        {/* Template & Background */}
        <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
          <h3 className="text-sm font-semibold text-gold-400">2. Style &amp; Background Rule</h3>
          <select
            value={templateId}
            disabled={randomizeTemplates}
            onChange={(e) => setTemplateId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100 disabled:opacity-40"
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={randomizeTemplates}
              onChange={(e) => setRandomizeTemplates(e.target.checked)}
              className="accent-gold-500"
            />
            Randomize templates per quote
          </label>

          <div>
            <label className="text-xs text-zinc-400 block mb-1">Background Rule</label>
            <select
              value={bgRule}
              onChange={(e) => setBgRule(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              <option value="random-collection">Random from Collection (no consecutive repeat)</option>
              <option value="single">Single Fixed Background</option>
              <option value="ai-unique">AI-Generate Unique Background per Quote</option>
            </select>
          </div>

          {bgRule === 'random-collection' && (
            <select
              value={bgCollection}
              onChange={(e) => setBgCollection(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              {bgCollections.map((c) => (
                <option key={c} value={c}>Collection: {c}</option>
              ))}
            </select>
          )}

          {bgRule === 'single' && (
            <div className="space-y-2">
              <select
                value={singleBgId}
                onChange={(e) => setSingleBgId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              >
                {backgrounds.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-5 gap-1.5 max-h-24 overflow-y-auto pr-1">
                {backgrounds.slice(0, 15).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSingleBgId(b.id)}
                    title={b.name}
                    className={`aspect-square rounded-lg overflow-hidden border-2 ${
                      singleBgId === b.id ? 'border-gold-500' : 'border-zinc-800'
                    }`}
                  >
                    <img src={assetUrl(b.filePath)} alt={b.name} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Style & Background Preview */}
          <div className="pt-2 border-t border-zinc-800">
            <div className="text-[11px] text-zinc-400 mb-2 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-gold-400" />
              Live Style &amp; Background Preview
            </div>
            <div className="rounded-xl bg-surface-950 border border-zinc-800 p-2 flex items-center justify-center min-h-[180px]">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Batch style preview"
                  className="max-h-52 rounded-lg object-contain shadow-lg"
                />
              ) : (
                <span className="text-xs text-zinc-500">Rendering preview...</span>
              )}
            </div>
          </div>
        </div>

        {/* Output Settings */}
        <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-3">
          <h3 className="text-sm font-semibold text-gold-400">3. Output &amp; Sizes</h3>
          <div className="flex flex-wrap gap-1.5">
            {CANVAS_PRESETS.slice(0, 5).map((p) => {
              const active = selectedSizes.includes(p.id);
              return (
                <button
                  key={p.id}
                  onClick={() =>
                    setSelectedSizes((prev) =>
                      active && prev.length > 1 ? prev.filter((x) => x !== p.id) : active ? prev : [...prev, p.id]
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] border ${
                    active ? 'bg-gold-500/20 border-gold-500 text-gold-200' : 'bg-surface-950 border-zinc-800 text-zinc-400'
                  }`}
                >
                  {p.name}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as any)}
              className="px-2.5 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              <option value="png">PNG</option>
              <option value="jpg">JPG</option>
              <option value="webp">WEBP</option>
            </select>
            <select
              value={scale}
              onChange={(e) => setScale(Number(e.target.value) as any)}
              className="px-2.5 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              <option value={1}>1x</option>
              <option value={2}>2x</option>
            </select>
            <select
              value={subfolderBy}
              onChange={(e) => setSubfolderBy(e.target.value as any)}
              className="px-2.5 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              <option value="date">By Date</option>
              <option value="tag">By Tag</option>
              <option value="none">Flat</option>
            </select>
          </div>

          <div className="flex gap-2">
            <input
              value={outputFolder}
              onChange={(e) => setOutputFolder(e.target.value)}
              placeholder="Default Exports Folder"
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
            />
            <button
              onClick={async () => {
                const f = await api.settings.pickFolder();
                if (f) setOutputFolder(f);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-surface-800 text-xs text-zinc-200"
            >
              Browse
            </button>
          </div>

          <input
            value={namingPattern}
            onChange={(e) => setNamingPattern(e.target.value)}
            placeholder="{date}_{index}_{first-words}"
            className="w-full px-2.5 py-1.5 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
          />

          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={exportCaptionsFile}
              onChange={(e) => setExportCaptionsFile(e.target.checked)}
              className="accent-gold-500"
            />
            Save captions + hashtags CSV
          </label>
        </div>
      </div>

      {/* Controls & Progress */}
      <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {!running ? (
              <button
                onClick={() => runBatch(false)}
                className="px-5 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-black font-semibold text-sm flex items-center gap-2"
              >
                <Play className="w-4 h-4" /> Start Batch Export ({targetQuotes.length * selectedSizes.length} items)
              </button>
            ) : (
              <>
                <button
                  onClick={() => {
                    pausedRef.current = !pausedRef.current;
                    setPaused(pausedRef.current);
                  }}
                  className="px-4 py-2 rounded-xl bg-surface-800 text-zinc-200 text-xs flex items-center gap-1.5"
                >
                  {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  {paused ? 'Resume' : 'Pause'}
                </button>
                <button
                  onClick={() => {
                    cancelRef.current = true;
                  }}
                  className="px-4 py-2 rounded-xl bg-red-600/20 border border-red-500/40 text-red-300 text-xs flex items-center gap-1.5"
                >
                  <Square className="w-4 h-4" /> Cancel
                </button>
              </>
            )}
            {errCount > 0 && !running && (
              <button
                onClick={() => runBatch(true)}
                className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retry Failed ({errCount})
              </button>
            )}
          </div>
          {jobs.length > 0 && (
            <span className="text-xs text-zinc-400">
              {doneCount} / {jobs.length} completed
            </span>
          )}
        </div>

        {jobs.length > 0 && (
          <div className="space-y-2">
            <div className="h-2 bg-surface-950 rounded-full overflow-hidden border border-zinc-800">
              <div
                className="h-full bg-gold-500 transition-all"
                style={{ width: `${Math.round((doneCount / jobs.length) * 100)}%` }}
              />
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
              {jobs.map((j) => (
                <div key={j.index} className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-surface-950">
                  <span className="text-zinc-300 truncate">{j.label}</span>
                  <span className="shrink-0 ml-2">
                    {j.status === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                    {j.status === 'error' && (
                      <span className="text-red-400 flex items-center gap-1">
                        <XCircle className="w-4 h-4" /> {j.error}
                      </span>
                    )}
                    {j.status === 'running' && <span className="text-gold-400">Rendering...</span>}
                    {j.status === 'pending' && <span className="text-zinc-600">Queued</span>}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
