import React, { useMemo, useState } from 'react';
import { FolderUp, ImagePlus, Sparkles, Star, Trash2, Upload, Wand2, X } from 'lucide-react';
import { AI_BG_TEMPLATES } from '../../shared/constants';
import { useApp } from '../context/AppContext';
import { api, assetUrl } from '../lib/api';

export const BackgroundsView: React.FC = () => {
  const { backgrounds, refreshAll, setEditorState, editorConfig, setActiveTab, toast, confirm } = useApp();

  const [folderFilter, setFolderFilter] = useState('All');
  const [favOnly, setFavOnly] = useState(false);
  const [showAi, setShowAi] = useState(false);

  // AI Background Generator state
  const [prompt, setPrompt] = useState(AI_BG_TEMPLATES[0].prompt);
  const [negativePrompt, setNegativePrompt] = useState('text, watermark, people faces, clutter');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '4:5' | '9:16' | '16:9'>('4:5');
  const [count, setCount] = useState(2);
  const [variant, setVariant] = useState<'dark moody' | 'cinematic' | 'warm'>('dark moody');
  const [emptyCenter, setEmptyCenter] = useState(true);
  const [generating, setGenerating] = useState(false);

  const folders = useMemo(() => {
    const s = new Set<string>(['All']);
    for (const b of backgrounds) s.add(b.folder || 'General');
    return Array.from(s);
  }, [backgrounds]);

  const filtered = useMemo(
    () =>
      backgrounds.filter((b) => {
        if (folderFilter !== 'All' && b.folder !== folderFilter) return false;
        if (favOnly && !b.favorite) return false;
        return true;
      }),
    [backgrounds, folderFilter, favOnly]
  );

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files).map((f: any) => f.path).filter(Boolean);
    if (files.length > 0) {
      const added = await api.backgrounds.uploadFiles(files, folderFilter === 'All' ? 'Uploaded' : folderFilter);
      if (added.length > 0) {
        await refreshAll();
        toast(`Added ${added.length} background(s)`, 'success');
      }
    }
  };

  const handleAiGenerate = async () => {
    if (!prompt.trim()) return;
    setGenerating(true);
    try {
      const created = await api.ai.generateBackground({
        prompt,
        negativePrompt,
        aspectRatio,
        count,
        emptyCenter,
        variant,
      });
      await refreshAll();
      toast(`Generated ${created.length} AI background(s)!`, 'success');
    } catch (err: any) {
      toast(err?.message || 'AI background generation failed', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="p-6 max-w-7xl mx-auto space-y-5"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Background Engine</h1>
          <p className="text-xs text-zinc-400">
            {backgrounds.length} backgrounds (20 built-in offline + uploaded &amp; AI-generated). Drag &amp; drop images anywhere here.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowAi((v) => !v)}
            className="px-4 py-2 rounded-xl bg-purple-600/25 border border-purple-500/40 text-purple-200 hover:bg-purple-600/35 text-xs font-medium flex items-center gap-1.5"
          >
            <Wand2 className="w-4 h-4" /> AI Background Generator
          </button>
          <button
            onClick={async () => {
              const added = await api.backgrounds.uploadFiles(undefined, folderFilter === 'All' ? 'Uploaded' : folderFilter);
              if (added.length > 0) {
                await refreshAll();
                toast(`Uploaded ${added.length} image(s)`, 'success');
              }
            }}
            className="px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-200 text-xs font-medium flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" /> Upload Images
          </button>
          <button
            onClick={async () => {
              const added = await api.backgrounds.importFolder();
              if (added.length > 0) {
                await refreshAll();
                toast(`Imported ${added.length} images from folder`, 'success');
              }
            }}
            className="px-4 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-black font-semibold text-xs flex items-center gap-1.5"
          >
            <FolderUp className="w-4 h-4" /> Import Folder
          </button>
        </div>
      </div>

      {/* AI Background Generator Panel */}
      {showAi && (
        <div className="p-5 rounded-2xl bg-surface-900 border border-purple-500/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-purple-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400" /> AI Background Generator (42 Prompt Templates)
            </h3>
            <button onClick={() => setShowAi(false)} className="text-zinc-500 hover:text-zinc-200">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Prompt Template Library ({AI_BG_TEMPLATES.length})</label>
              <select
                onChange={(e) => {
                  const found = AI_BG_TEMPLATES.find((t) => t.id === e.target.value);
                  if (found) setPrompt(found.prompt);
                }}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
              >
                {AI_BG_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.category}] {t.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Style Variant</label>
              <div className="grid grid-cols-3 gap-2">
                {(['dark moody', 'cinematic', 'warm'] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setVariant(v)}
                    className={`py-2 rounded-xl text-xs capitalize border ${
                      variant === v ? 'border-gold-500 bg-gold-500/15 text-gold-300' : 'border-zinc-800 bg-surface-950 text-zinc-400'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs text-zinc-400 block mb-1">Prompt</label>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Aspect Ratio</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
              >
                <option value="4:5">4:5 (Instagram Portrait)</option>
                <option value="1:1">1:1 (Square)</option>
                <option value="9:16">9:16 (Reel / Story)</option>
                <option value="16:9">16:9 (Landscape)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Variations (1-8)</label>
              <input
                type="number"
                min={1}
                max={8}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Negative Prompt</label>
              <input
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={emptyCenter}
                onChange={(e) => setEmptyCenter(e.target.checked)}
                className="accent-gold-500"
              />
              Leave empty space in center for quote text
            </label>
            <button
              onClick={handleAiGenerate}
              disabled={generating}
              className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              {generating ? 'Generating...' : 'Generate & Save to Library'}
            </button>
          </div>
        </div>
      )}

      {/* Folder Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {folders.map((f) => (
          <button
            key={f}
            onClick={() => setFolderFilter(f)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border ${
              folderFilter === f
                ? 'bg-gold-500 text-black border-gold-500'
                : 'bg-surface-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            {f}
          </button>
        ))}
        <button
          onClick={() => setFavOnly((v) => !v)}
          className={`px-3.5 py-1.5 rounded-xl text-xs border flex items-center gap-1.5 ${
            favOnly ? 'bg-gold-500/20 border-gold-500/50 text-gold-300' : 'bg-surface-900 border-zinc-800 text-zinc-400'
          }`}
        >
          <Star className="w-3.5 h-3.5" /> Favorites
        </button>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
        {filtered.map((bg) => (
          <div
            key={bg.id}
            className="group relative rounded-2xl overflow-hidden bg-surface-900 border border-zinc-800 hover:border-gold-500/50 transition"
          >
            <div className="aspect-[4/5] bg-surface-950">
              <img src={assetUrl(bg.filePath)} alt={bg.name} loading="lazy" className="w-full h-full object-cover" />
            </div>
            <div className="p-2.5 flex items-center justify-between gap-1">
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-200 truncate">{bg.name}</div>
                <div className="text-[10px] text-zinc-500 truncate">{bg.folder}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={async () => {
                    await api.backgrounds.update({ ...bg, favorite: !bg.favorite });
                    await refreshAll();
                  }}
                  className={bg.favorite ? 'text-gold-400' : 'text-zinc-600 hover:text-zinc-300'}
                >
                  <Star className="w-3.5 h-3.5 fill-current" />
                </button>
                {!bg.isBuiltin && (
                  <button
                    onClick={() =>
                      confirm('Delete Background', `Delete "${bg.name}"?`, async () => {
                        await api.backgrounds.delete(bg.id);
                        await refreshAll();
                      })
                    }
                    className="text-zinc-600 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <button
              onClick={() => {
                setEditorState({
                  config: {
                    ...editorConfig,
                    background: { ...editorConfig.background, id: bg.id, filePath: bg.filePath },
                  },
                });
                setActiveTab('editor');
                toast(`Applied background "${bg.name}"`, 'success');
              }}
              className="absolute top-2 left-2 opacity-0 group-hover:opacity-100 px-2.5 py-1 rounded-lg bg-black/80 text-gold-300 text-[11px] font-medium flex items-center gap-1 transition"
            >
              <ImagePlus className="w-3 h-3" /> Use in Editor
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
