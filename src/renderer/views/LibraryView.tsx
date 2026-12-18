import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Download,
  Edit3,
  FileUp,
  Layers,
  MessageSquareText,
  Plus,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Wand2,
  X,
  Copy,
} from 'lucide-react';
import { QUOTE_CATEGORIES, QUOTE_LANGUAGES, TAG_COLORS } from '../../shared/constants';
import { Quote, QuoteLanguage } from '../../shared/types';
import { normalizeQuoteForDup } from '../../shared/utils';
import { CaptionModal } from '../components/CaptionModal';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';

export const LibraryView: React.FC = () => {
  const {
    quotes,
    refreshAll,
    openQuoteInEditor,
    setBatchSelectedQuoteIds,
    setActiveTab,
    toast,
    confirm,
    settings,
  } = useApp();

  const [search, setSearch] = useState('');
  const [filterTag, setFilterTag] = useState('All');
  const [filterLang, setFilterLang] = useState('All');
  const [filterStatus, setFilterStatus] = useState<'all' | 'unused' | 'used'>('all');
  const [filterFav, setFilterFav] = useState(false);
  const [sortBy, setSortBy] = useState<'date' | 'length' | 'alpha'>('date');
  const [visibleLimit, setVisibleLimit] = useState(100);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingQuote, setEditingQuote] = useState<Partial<Quote> | null>(null);
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkLang, setBulkLang] = useState<QuoteLanguage>('English');
  const [bulkCategory, setBulkCategory] = useState('Life');

  // AI Quote Generator panel
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiNiche, setAiNiche] = useState(settings?.defaultNiche || 'Deep life reflections');
  const [aiTone, setAiTone] = useState(settings?.defaultTone || 'deep');
  const [aiLang, setAiLang] = useState<QuoteLanguage>(settings?.defaultLanguage || 'English');
  const [aiCount, setAiCount] = useState(10);
  const [aiStyleSample, setAiStyleSample] = useState('');
  const [aiAvoidDups, setAiAvoidDups] = useState(true);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiResults, setAiResults] = useState<Array<{ text: string; author: string; category: string; checked: boolean }>>([]);

  // AI transform loading id
  const [transformingId, setTransformingId] = useState<string | null>(null);
  const [captionQuote, setCaptionQuote] = useState<Quote | null>(null);

  // Ready-made Claude Prompt modal
  const [showClaudePrompt, setShowClaudePrompt] = useState(false);
  const [claudeNiche, setClaudeNiche] = useState(settings?.defaultNiche || 'Deep life reflections, quiet strength & healing');
  const [claudeLang, setClaudeLang] = useState<QuoteLanguage>(settings?.defaultLanguage || 'English');
  const [claudeCount, setClaudeCount] = useState(30);
  const [claudeFormat, setClaudeFormat] = useState<'txt' | 'json'>('txt');

  // Bulk delete menu & category modal
  const [showBulkDeleteMenu, setShowBulkDeleteMenu] = useState(false);
  const [deleteCatTarget, setDeleteCatTarget] = useState<string | null>(null);

  const claudePromptText = useMemo(() => {
    if (claudeFormat === 'txt') {
      return `Generate ${claudeCount} unique, original, deeply aesthetic quotes about "${claudeNiche}" in ${claudeLang}.
Style: Short-to-medium (8–20 words), poetic, emotionally resonant, suitable for dark moody quote cards (like Khamosh Alfaaz). Avoid clichés and repetitive phrasing.

IMPORTANT OUTPUT FORMAT (for QuoteForge .txt import):
- Create a downloadable .txt file named "quotes-${claudeLang.toLowerCase().replace(/\s+/g, '-')}.txt"
- Put EXACTLY ONE quote per line.
- Do NOT include numbering (no "1.", "2."), bullet points, quotation marks around lines, author names, headers, or blank lines between quotes.
- Every line must be a clean, standalone quote ready to import directly.`;
    }
    return `Generate ${claudeCount} unique, original, deeply aesthetic quotes about "${claudeNiche}" in ${claudeLang}.
Style: Short-to-medium (8–20 words), poetic, emotionally resonant, suitable for dark moody quote cards (like Khamosh Alfaaz). Avoid clichés and repetitive phrasing.

IMPORTANT OUTPUT FORMAT (for QuoteForge .json import):
- Create a downloadable .json file named "quotes-${claudeLang.toLowerCase().replace(/\s+/g, '-')}.json"
- Output a valid JSON array of objects with ONLY these exact keys:
  "text": string (the quote without surrounding quotation marks),
  "author": string (empty "" if original),
  "language": "${claudeLang}",
  "category": one of ["Motivation", "Sad", "Love", "Islamic", "Life", "Attitude", "Success", "Friendship"],
  "tags": array of 1-3 short tag strings,
  "caption": string (short social media caption),
  "hashtags": string (space-separated #hashtags)
- Return valid JSON only (no trailing commas, no comments).`;
  }, [claudeCount, claudeNiche, claudeLang, claudeFormat]);

  const existingNormalized = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of quotes) {
      const n = normalizeQuoteForDup(q.text);
      map.set(n, (map.get(n) || 0) + 1);
    }
    return map;
  }, [quotes]);

  const allTags = useMemo(() => {
    const s = new Set<string>(QUOTE_CATEGORIES);
    for (const q of quotes) {
      for (const t of q.tags) s.add(t);
    }
    return ['All', ...Array.from(s)];
  }, [quotes]);

  const filteredQuotes = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    let list = quotes.filter((q) => {
      if (qLower && !q.text.toLowerCase().includes(qLower) && !q.author.toLowerCase().includes(qLower)) return false;
      if (filterTag !== 'All' && !q.tags.includes(filterTag) && q.category !== filterTag) return false;
      if (filterLang !== 'All' && q.language !== filterLang) return false;
      if (filterStatus !== 'all' && q.status !== filterStatus) return false;
      if (filterFav && !q.favorite) return false;
      return true;
    });

    if (sortBy === 'length') {
      list = [...list].sort((a, b) => a.text.length - b.text.length);
    } else if (sortBy === 'alpha') {
      list = [...list].sort((a, b) => a.text.localeCompare(b.text));
    }
    return list;
  }, [quotes, search, filterTag, filterLang, filterStatus, filterFav, sortBy]);

  const visibleQuotes = filteredQuotes.slice(0, visibleLimit);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveQuote = async () => {
    if (!editingQuote?.text?.trim()) {
      toast('Quote text cannot be empty', 'warning');
      return;
    }
    const norm = normalizeQuoteForDup(editingQuote.text);
    const isDup = !editingQuote.id && (existingNormalized.get(norm) || 0) > 0;
    if (isDup) {
      toast('Warning: A very similar quote already exists in your library.', 'warning');
    }

    if (editingQuote.id) {
      await api.quotes.update(editingQuote as Quote);
      toast('Quote updated', 'success');
    } else {
      await api.quotes.add({
        text: editingQuote.text.trim(),
        author: editingQuote.author?.trim() || '',
        language: editingQuote.language || 'English',
        category: editingQuote.category || 'Life',
        tags: editingQuote.tags?.length ? editingQuote.tags : [editingQuote.category || 'Life'],
        favorite: Boolean(editingQuote.favorite),
        status: 'unused',
        highlights: [],
        caption: '',
        hashtags: '',
      });
      toast('Quote added to library', 'success');
    }
    setEditingQuote(null);
    await refreshAll();
  };

  const handleBulkPasteImport = async () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    await api.quotes.addBulk(
      lines.map((text) => ({
        text,
        author: '',
        language: bulkLang,
        category: bulkCategory,
        tags: [bulkCategory],
        favorite: false,
        status: 'unused',
        highlights: [],
        caption: '',
        hashtags: '',
      }))
    );
    toast(`Imported ${lines.length} quotes!`, 'success');
    setBulkText('');
    setShowBulkPaste(false);
    await refreshAll();
  };

  const handleAiGenerate = async () => {
    setAiGenerating(true);
    try {
      const res = await api.ai.generateQuotes({
        niche: aiNiche,
        tone: aiTone,
        language: aiLang,
        count: aiCount,
        styleSample: aiStyleSample,
        avoidTexts: aiAvoidDups ? quotes.slice(0, 40).map((q) => q.text) : [],
      });
      setAiResults(res.map((r: any) => ({ ...r, checked: true })));
      toast(`Generated ${res.length} quotes!`, 'success');
    } catch (err: any) {
      toast(err?.message || 'AI Quote generation failed. Check API key in Settings.', 'error');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleAddAiSelected = async () => {
    const chosen = aiResults.filter((r) => r.checked);
    if (!chosen.length) return;
    await api.quotes.addBulk(
      chosen.map((r) => ({
        text: r.text,
        author: r.author || '',
        language: aiLang,
        category: r.category || 'Life',
        tags: [r.category || 'Life'],
        favorite: false,
        status: 'unused',
        highlights: [],
        caption: '',
        hashtags: '',
      }))
    );
    toast(`Added ${chosen.length} AI quotes to library`, 'success');
    setAiResults([]);
    setShowAiPanel(false);
    await refreshAll();
  };

  const handleTransform = async (q: Quote, action: 'rewrite' | 'shorten' | 'poetic' | 'translate') => {
    setTransformingId(q.id);
    try {
      const targetLanguage = action === 'translate' ? (q.language === 'English' ? 'Urdu' : 'English') : undefined;
      const newText = await api.ai.transformQuote({ text: q.text, action, targetLanguage });
      await api.quotes.update({
        ...q,
        text: newText,
        language: targetLanguage || q.language,
      });
      await refreshAll();
      toast(`Quote updated (${action})!`, 'success');
    } catch (err: any) {
      toast(err?.message || 'AI transform failed. Check Settings.', 'error');
    } finally {
      setTransformingId(null);
    }
  };

  const handleBulkTag = async (tag: string) => {
    const ids = Array.from(selectedIds);
    for (const q of quotes.filter((x) => ids.includes(x.id))) {
      if (!q.tags.includes(tag)) {
        await api.quotes.update({ ...q, tags: [...q.tags, tag] });
      }
    }
    toast(`Tagged ${ids.length} quotes with "${tag}"`, 'success');
    await refreshAll();
  };

  const handleBulkDelete = () => {
    const ids = Array.from(selectedIds);
    confirm('Delete Quotes', `Delete ${ids.length} selected quote(s)? This cannot be undone.`, async () => {
      await api.quotes.delete(ids);
      setSelectedIds(new Set());
      await refreshAll();
      toast(`Deleted ${ids.length} quotes`, 'info');
    });
  };

  const handleDeleteUsed = () => {
    setShowBulkDeleteMenu(false);
    const usedIds = quotes.filter((q) => q.status === 'used').map((q) => q.id);
    if (usedIds.length === 0) {
      toast('No used quotes to delete', 'info');
      return;
    }
    confirm('Delete Used Quotes', `Delete all ${usedIds.length} used quote(s)? This cannot be undone.`, async () => {
      await api.quotes.delete(usedIds);
      setSelectedIds(new Set());
      await refreshAll();
      toast(`Deleted ${usedIds.length} used quote(s)`, 'info');
    });
  };

  const handleDeleteAll = () => {
    setShowBulkDeleteMenu(false);
    if (quotes.length === 0) return;
    confirm('Delete ALL Quotes', `Permanently delete ALL ${quotes.length} quotes in your library? This cannot be undone.`, async () => {
      await api.quotes.delete(quotes.map((q) => q.id));
      setSelectedIds(new Set());
      await refreshAll();
      toast('All quotes deleted', 'info');
    });
  };

  const handleSendToBatch = () => {
    setBatchSelectedQuoteIds(Array.from(selectedIds));
    setActiveTab('batch');
  };

  const bulkPreviewLines = bulkText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Quote Library</h1>
          <p className="text-xs text-zinc-400">
            {filteredQuotes.length} shown of {quotes.length} total quotes
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowAiPanel((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-purple-600/20 border border-purple-500/40 text-purple-200 hover:bg-purple-600/30 text-xs font-medium flex items-center gap-1.5"
          >
            <Wand2 className="w-4 h-4" /> AI Generate
          </button>
          <button
            onClick={() => setShowClaudePrompt(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 hover:bg-amber-500/25 text-xs font-medium flex items-center gap-1.5"
          >
            <Copy className="w-4 h-4" /> Copy Claude Prompt
          </button>
          <button
            onClick={() => setShowBulkPaste(true)}
            className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-200 text-xs font-medium flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Bulk Paste
          </button>
          <button
            onClick={async () => {
              const res = await api.quotes.importFile();
              if (res.imported > 0) {
                await refreshAll();
                toast(`Imported ${res.imported} quotes`, 'success');
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-200 text-xs font-medium flex items-center gap-1.5"
          >
            <FileUp className="w-4 h-4" /> Import (.txt/.csv/.json)
          </button>
          <button
            onClick={() => api.quotes.exportFile('csv').then((p) => p && toast(`Exported CSV to ${p}`, 'success'))}
            className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-200 text-xs font-medium flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            onClick={() => api.quotes.exportFile('json').then((p) => p && toast(`Exported JSON to ${p}`, 'success'))}
            className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-200 text-xs font-medium flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> JSON
          </button>
          <div className="relative">
            <button
              onClick={() => setShowBulkDeleteMenu((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-red-600/15 border border-red-500/40 hover:bg-red-600/25 text-red-300 text-xs font-medium flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" /> Delete Options ▾
            </button>
            {showBulkDeleteMenu && (
              <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-surface-900 border border-zinc-800 shadow-2xl py-1.5 z-30">
                <button
                  onClick={handleDeleteUsed}
                  className="w-full text-left px-3.5 py-2 text-xs text-zinc-200 hover:bg-surface-800"
                >
                  Delete Used Quotes ({quotes.filter((q) => q.status === 'used').length})
                </button>
                <button
                  onClick={() => {
                    setShowBulkDeleteMenu(false);
                    setDeleteCatTarget(allTags.find((t) => t !== 'All') || 'Life');
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-zinc-200 hover:bg-surface-800"
                >
                  Delete by Category / Tag...
                </button>
                <div className="my-1 border-t border-zinc-800" />
                <button
                  onClick={handleDeleteAll}
                  className="w-full text-left px-3.5 py-2 text-xs text-red-400 hover:bg-red-600/20 font-medium"
                >
                  Delete All Quotes ({quotes.length})
                </button>
              </div>
            )}
          </div>
          <button
            onClick={() =>
              setEditingQuote({
                text: '',
                author: '',
                language: 'English',
                category: 'Life',
                tags: ['Life'],
                favorite: false,
              })
            }
            className="px-4 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-black font-semibold text-xs flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> New Quote
          </button>
        </div>
      </div>

      {/* AI Generator Panel */}
      {showAiPanel && (
        <div className="p-5 rounded-2xl bg-surface-900 border border-purple-500/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-purple-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400" /> AI Quote Generator (Gemini)
            </h3>
            <button onClick={() => setShowAiPanel(false)} className="text-zinc-500 hover:text-zinc-200">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Niche / Topic</label>
              <input
                value={aiNiche}
                onChange={(e) => setAiNiche(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Tone</label>
              <select
                value={aiTone}
                onChange={(e) => setAiTone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="deep">Deep</option>
                <option value="sad">Sad</option>
                <option value="motivational">Motivational</option>
                <option value="poetic">Poetic</option>
                <option value="savage">Savage</option>
                <option value="spiritual">Spiritual</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Language</label>
              <select
                value={aiLang}
                onChange={(e) => setAiLang(e.target.value as QuoteLanguage)}
                className="w-full px-3 py-2 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              >
                {QUOTE_LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Count (1-100)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={aiCount}
                onChange={(e) => setAiCount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Style like (optional sample lines)</label>
            <textarea
              rows={2}
              value={aiStyleSample}
              onChange={(e) => setAiStyleSample(e.target.value)}
              placeholder="e.g., Pure soul always wins in the end."
              className="w-full px-3 py-2 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={aiAvoidDups}
                onChange={(e) => setAiAvoidDups(e.target.checked)}
                className="accent-gold-500"
              />
              Avoid duplicates of existing library
            </label>
            <button
              onClick={handleAiGenerate}
              disabled={aiGenerating}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              {aiGenerating ? 'Generating...' : 'Generate Quotes'}
            </button>
          </div>

          {aiResults.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-zinc-800">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400">{aiResults.filter((r) => r.checked).length} selected</span>
                <button
                  onClick={handleAddAiSelected}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  Add Selected to Library
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {aiResults.map((r, idx) => (
                  <label
                    key={idx}
                    className="flex items-start gap-2.5 p-2.5 rounded-lg bg-surface-950 border border-zinc-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={r.checked}
                      onChange={() =>
                        setAiResults((prev) => prev.map((x, i) => (i === idx ? { ...x, checked: !x.checked } : x)))
                      }
                      className="mt-1 accent-gold-500"
                    />
                    <div className="text-xs text-zinc-200 flex-1">
                      {r.text} <span className="text-zinc-500 ml-1">({r.category})</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-2xl bg-surface-900 border border-zinc-800">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search quotes or authors..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-gold-500"
          />
        </div>
        <select
          value={filterTag}
          onChange={(e) => setFilterTag(e.target.value)}
          className="px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
        >
          {allTags.map((t) => (
            <option key={t} value={t}>{t === 'All' ? 'All Tags' : t}</option>
          ))}
        </select>
        <select
          value={filterLang}
          onChange={(e) => setFilterLang(e.target.value)}
          className="px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
        >
          <option value="All">All Languages</option>
          {QUOTE_LANGUAGES.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as any)}
          className="px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
        >
          <option value="all">All Status</option>
          <option value="unused">Unused</option>
          <option value="used">Used</option>
        </select>
        <button
          onClick={() => setFilterFav((v) => !v)}
          className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-1.5 ${
            filterFav ? 'bg-gold-500/20 border-gold-500/50 text-gold-300' : 'bg-surface-950 border-zinc-800 text-zinc-400'
          }`}
        >
          <Star className="w-3.5 h-3.5" /> Favorites
        </button>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
        >
          <option value="date">Newest First</option>
          <option value="length">Shortest First</option>
          <option value="alpha">A → Z</option>
        </select>
      </div>

      {/* Bulk Actions Bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-gold-500/10 border border-gold-500/30">
          <div className="flex items-center gap-3 text-xs text-gold-200 font-medium">
            <CheckSquare className="w-4 h-4" /> {selectedIds.size} selected
            <button onClick={() => setSelectedIds(new Set())} className="underline text-zinc-400">
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              onChange={(e) => {
                if (e.target.value) handleBulkTag(e.target.value);
                e.target.value = '';
              }}
              className="px-2.5 py-1.5 rounded-lg bg-surface-900 border border-zinc-700 text-xs text-zinc-200"
            >
              <option value="">+ Add Tag...</option>
              {QUOTE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button
              onClick={handleSendToBatch}
              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1"
            >
              <Layers className="w-3.5 h-3.5" /> Send to Batch
            </button>
            <button
              onClick={handleBulkDelete}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </div>
      )}

      {/* Quotes List */}
      <div className="space-y-2.5">
        {visibleQuotes.map((q) => {
          const isDup = (existingNormalized.get(normalizeQuoteForDup(q.text)) || 0) > 1;
          return (
            <div
              key={q.id}
              className="p-4 rounded-2xl bg-surface-900 border border-zinc-800/80 hover:border-zinc-700 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={selectedIds.has(q.id)}
                  onChange={() => toggleSelect(q.id)}
                  className="mt-1.5 accent-gold-500"
                />
                <button
                  onClick={async () => {
                    await api.quotes.update({ ...q, favorite: !q.favorite });
                    await refreshAll();
                  }}
                  className={`mt-1 ${q.favorite ? 'text-gold-400' : 'text-zinc-600 hover:text-zinc-400'}`}
                >
                  <Star className="w-4 h-4 fill-current" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-zinc-100 leading-relaxed" dir="auto">
                    {q.text}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    {q.author && <span className="text-xs text-zinc-400">— {q.author}</span>}
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-surface-800 text-zinc-300">
                      {q.language}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        q.status === 'used' ? 'bg-zinc-800 text-zinc-400' : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {q.status}
                    </span>
                    {q.tags.map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded-full text-[10px] font-medium flex items-center gap-1"
                        style={{
                          backgroundColor: `${TAG_COLORS[t] || '#a1a1aa'}20`,
                          color: TAG_COLORS[t] || '#d4d4d8',
                        }}
                      >
                        <Tag className="w-2.5 h-2.5" /> {t}
                      </span>
                    ))}
                    {isDup && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/15 text-amber-300 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Duplicate
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  onClick={() => openQuoteInEditor(q)}
                  className="px-3 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-400 text-black font-semibold text-xs"
                >
                  Open in Editor
                </button>
                <button
                  onClick={() => setCaptionQuote(q)}
                  title="Caption & Hashtags"
                  className="px-2.5 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-zinc-300 text-xs flex items-center gap-1"
                >
                  <MessageSquareText className="w-3.5 h-3.5" /> Caption
                </button>
                {(['rewrite', 'shorten', 'poetic', 'translate'] as const).map((act) => (
                  <button
                    key={act}
                    disabled={transformingId === q.id}
                    onClick={() => handleTransform(q, act)}
                    className="px-2 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-zinc-300 text-[11px] capitalize disabled:opacity-40"
                  >
                    {act}
                  </button>
                ))}
                <button
                  onClick={() => setEditingQuote(q)}
                  className="p-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-zinc-300"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() =>
                    confirm('Delete Quote', 'Delete this quote permanently?', async () => {
                      await api.quotes.delete([q.id]);
                      await refreshAll();
                    })
                  }
                  className="p-1.5 rounded-lg bg-surface-800 hover:bg-red-600/30 text-zinc-400 hover:text-red-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {filteredQuotes.length > visibleLimit && (
          <div className="text-center pt-2">
            <button
              onClick={() => setVisibleLimit((l) => l + 100)}
              className="px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200"
            >
              Load More ({filteredQuotes.length - visibleLimit} remaining)
            </button>
          </div>
        )}
      </div>

      {/* Add/Edit Quote Modal */}
      {editingQuote && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-zinc-100">
              {editingQuote.id ? 'Edit Quote' : 'Add New Quote'}
            </h3>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Quote Text</label>
              <textarea
                rows={4}
                dir="auto"
                value={editingQuote.text || ''}
                onChange={(e) => setEditingQuote({ ...editingQuote, text: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-sm text-zinc-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Author / Source</label>
                <input
                  value={editingQuote.author || ''}
                  onChange={(e) => setEditingQuote({ ...editingQuote, author: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Language</label>
                <select
                  value={editingQuote.language || 'English'}
                  onChange={(e) => setEditingQuote({ ...editingQuote, language: e.target.value as QuoteLanguage })}
                  className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                >
                  {QUOTE_LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Category & Tags (comma-separated)</label>
              <input
                value={(editingQuote.tags || []).join(', ')}
                onChange={(e) =>
                  setEditingQuote({
                    ...editingQuote,
                    tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean),
                    category: e.target.value.split(',')[0]?.trim() || 'Life',
                  })
                }
                placeholder="Motivation, Life, Islamic"
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditingQuote(null)} className="px-4 py-2 rounded-xl bg-surface-800 text-xs text-zinc-300">
                Cancel
              </button>
              <button onClick={handleSaveQuote} className="px-4 py-2 rounded-xl bg-gold-500 text-black font-semibold text-xs">
                Save Quote
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Paste Modal */}
      {showBulkPaste && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-xl w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-zinc-100">Bulk Paste Quotes (1 line = 1 quote)</h3>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={bulkLang}
                onChange={(e) => setBulkLang(e.target.value as QuoteLanguage)}
                className="px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
              >
                {QUOTE_LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              <select
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value)}
                className="px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
              >
                {QUOTE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <textarea
              rows={6}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="Paste quotes here, one per line..."
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
            <div className="text-xs text-zinc-400">
              Preview: <strong className="text-gold-400">{bulkPreviewLines.length}</strong> quote(s) detected
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowBulkPaste(false)} className="px-4 py-2 rounded-xl bg-surface-800 text-xs text-zinc-300">
                Cancel
              </button>
              <button
                onClick={handleBulkPasteImport}
                disabled={bulkPreviewLines.length === 0}
                className="px-4 py-2 rounded-xl bg-gold-500 text-black font-semibold text-xs disabled:opacity-40"
              >
                Import {bulkPreviewLines.length} Quotes
              </button>
            </div>
          </div>
        </div>
      )}

      {captionQuote && <CaptionModal quote={captionQuote} onClose={() => setCaptionQuote(null)} />}

      {/* Ready-made Claude Prompt Modal */}
      {showClaudePrompt && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
                <Copy className="w-5 h-5 text-gold-400" /> Ready-Made Prompt for Claude
              </h3>
              <button onClick={() => setShowClaudePrompt(false)} className="text-zinc-500 hover:text-zinc-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-zinc-400">
              Copy this prompt and paste it into Claude. Claude will generate unique quotes and give you a downloadable{' '}
              <strong className="text-zinc-200">.{claudeFormat}</strong> file that you can directly import using{' '}
              <strong className="text-gold-300">Import (.txt/.csv/.json)</strong>.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="col-span-2">
                <label className="text-xs text-zinc-400 block mb-1">Topic / Niche</label>
                <input
                  value={claudeNiche}
                  onChange={(e) => setClaudeNiche(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Language</label>
                <select
                  value={claudeLang}
                  onChange={(e) => setClaudeLang(e.target.value as QuoteLanguage)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                >
                  {QUOTE_LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Count &amp; Format</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={5}
                    max={200}
                    value={claudeCount}
                    onChange={(e) => setClaudeCount(Number(e.target.value))}
                    className="w-1/2 px-2 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                  />
                  <select
                    value={claudeFormat}
                    onChange={(e) => setClaudeFormat(e.target.value as 'txt' | 'json')}
                    className="w-1/2 px-2 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                  >
                    <option value="txt">.txt</option>
                    <option value="json">.json</option>
                  </select>
                </div>
              </div>
            </div>

            <textarea
              readOnly
              rows={10}
              value={claudePromptText}
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200 font-mono leading-relaxed focus:outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowClaudePrompt(false)}
                className="px-4 py-2 rounded-xl bg-surface-800 text-xs text-zinc-300"
              >
                Close
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(claudePromptText);
                  toast('Claude prompt copied to clipboard!', 'success');
                }}
                className="px-5 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-black font-semibold text-xs flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Prompt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete by Category / Tag Modal */}
      {deleteCatTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-100">Delete Quotes by Category / Tag</h3>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Select Category / Tag</label>
              <select
                value={deleteCatTarget}
                onChange={(e) => setDeleteCatTarget(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              >
                {allTags
                  .filter((t) => t !== 'All')
                  .map((t) => {
                    const cnt = quotes.filter((q) => q.category === t || q.tags.includes(t)).length;
                    return (
                      <option key={t} value={t}>
                        {t} ({cnt} quotes)
                      </option>
                    );
                  })}
              </select>
            </div>
            <div className="text-xs text-zinc-400">
              Matching quotes:{' '}
              <strong className="text-red-400">
                {quotes.filter((q) => q.category === deleteCatTarget || q.tags.includes(deleteCatTarget)).length}
              </strong>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteCatTarget(null)}
                className="px-4 py-2 rounded-xl bg-surface-800 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const cat = deleteCatTarget;
                  const ids = quotes.filter((q) => q.category === cat || q.tags.includes(cat)).map((q) => q.id);
                  setDeleteCatTarget(null);
                  if (ids.length === 0) {
                    toast(`No quotes found in "${cat}"`, 'info');
                    return;
                  }
                  await api.quotes.delete(ids);
                  setSelectedIds(new Set());
                  await refreshAll();
                  toast(`Deleted ${ids.length} quote(s) in "${cat}"`, 'info');
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-xs"
              >
                Delete Matching Quotes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
