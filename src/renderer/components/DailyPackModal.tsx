import React, { useState } from 'react';
import { CheckCircle2, FolderOpen, Loader2, Sparkles, X } from 'lucide-react';
import { formatBatchFilename } from '../../shared/utils';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { renderCardToDataUrl } from '../lib/cardRenderer';

export const DailyPackModal: React.FC = () => {
  const {
    showDailyPack,
    setShowDailyPack,
    settings,
    quotes,
    templates,
    backgrounds,
    activeBrand,
    refreshAll,
    toast,
  } = useApp();

  const [running, setRunning] = useState(false);
  const [variedDesigns, setVariedDesigns] = useState(true);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [doneFolder, setDoneFolder] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ cards: number; reels: number; aiUsed: boolean } | null>(null);
  const cancelRef = React.useRef(false);

  if (!showDailyPack) return null;

  const runDailyPack = async () => {
    setRunning(true);
    cancelRef.current = false;
    setDoneFolder(null);
    setSummary(null);
    setProgress(5);

    try {
      const count = settings?.dailyPackCount || 5;
      const defaultTpl = templates.find((t) => t.id === settings?.dailyPackTemplateId) || templates[0];
      if (!defaultTpl) throw new Error('No template available');

      // Build shuffled pool of diverse templates (excluding RTL-only Urdu template for non-Urdu quotes)
      const shuffledTemplates = [...templates].sort(() => Math.random() - 0.5);

      const appInfo = await api.system.getAppInfo();
      const baseExport = settings?.defaultExportFolder || appInfo.paths.exportsDir;
      const dateStr = new Date().toISOString().slice(0, 10);
      const datedFolder = `${baseExport}/${dateStr}-daily-pack`.replace(/\\/g, '/');

      let selectedQuotes = [];
      let aiUsed = false;

      if (settings?.hasGeminiKey) {
        setStatusMsg(`Generating ${count} fresh quotes with Gemini AI...`);
        try {
          const generated = await api.ai.generateQuotes({
            niche: settings.defaultNiche || 'Deep life reflections',
            tone: settings.defaultTone || 'deep',
            language: settings.defaultLanguage || 'English',
            count,
            avoidTexts: quotes.slice(0, 25).map((q) => q.text),
          });
          const added = await api.quotes.addBulk(
            generated.map((g: any) => ({
              text: g.text,
              author: g.author,
              language: settings.defaultLanguage || 'English',
              category: g.category || 'Life',
              tags: [g.category || 'Life'],
              favorite: false,
              status: 'unused',
              highlights: [],
              caption: '',
              hashtags: '',
            }))
          );
          selectedQuotes = added;
          aiUsed = true;
        } catch (err: any) {
          toast(`AI quote generation failed (${err?.message}). Falling back to Library quotes.`, 'warning');
        }
      } else {
        toast('No Gemini API key configured — using unused Library quotes (offline mode).', 'info');
      }

      if (selectedQuotes.length === 0) {
        const unused = quotes.filter((q) => q.status === 'unused');
        const pool = unused.length >= count ? unused : quotes;
        selectedQuotes = pool.slice(0, count);
      }

      if (selectedQuotes.length === 0) {
        throw new Error('No quotes available in Library.');
      }

      const bgPool =
        settings?.dailyPackBgCollection && settings.dailyPackBgCollection !== 'All'
          ? backgrounds.filter((b) => b.folder === settings.dailyPackBgCollection)
          : backgrounds;
      const validBgs = bgPool.length > 0 ? bgPool : backgrounds;

      // Shuffle dark/moody backgrounds so dark templates always stay high-contrast
      const darkBgs = validBgs.filter((b) => b.id !== 'builtin-minimal-ivory' && b.id !== 'builtin-warm-sepia');
      const bgSource = darkBgs.length > 0 ? darkBgs : validBgs;
      const shuffledBgs = [...bgSource].sort(() => Math.random() - 0.5);

      let cardsRendered = 0;
      let reelsRendered = 0;
      const csvLines = ['index,quote,caption,hashtags'];

      // Pre-generate AI captions in parallel (if key is set) instead of slow sequential calls
      let parallelCaptions: Array<{ caption: string; hashtags: string } | null> = selectedQuotes.map(() => null);
      if (settings?.hasGeminiKey && !cancelRef.current) {
        setProgress(20);
        setStatusMsg(`Generating captions for ${selectedQuotes.length} quotes...`);
        const capResults = await Promise.allSettled(
          selectedQuotes.map((q: any) =>
            q.caption
              ? Promise.resolve({ caption: q.caption, hashtags: q.hashtags })
              : api.ai.generateCaption({
                  text: q.text,
                  style: 'emotional',
                  hashtagCount: 10,
                  includeEmoji: true,
                  language: q.language,
                  brandVoice: settings.brandVoice,
                  bannedWords: settings.bannedWords,
                })
          )
        );
        parallelCaptions = capResults.map((r) => (r.status === 'fulfilled' ? r.value : null));
      }

      for (let i = 0; i < selectedQuotes.length; i++) {
        if (cancelRef.current) {
          setStatusMsg('Cancelled by user.');
          break;
        }
        const q = selectedQuotes[i];
        setProgress(Math.round(28 + ((i + 0.3) / selectedQuotes.length) * 68));
        setStatusMsg(`Rendering card ${i + 1} of ${selectedQuotes.length}...`);

        const isRtlQuote = q.language === 'Urdu' || /[\u0600-\u06FF]/.test(q.text);
        const compatibleTemplates = shuffledTemplates.filter((t) =>
          isRtlQuote ? true : t.id !== 'tpl-urdu-nastaliq' && t.config?.textBlock?.rtl !== 'rtl'
        );
        const tpl = variedDesigns
          ? (isRtlQuote
              ? templates.find((t) => t.id === 'tpl-urdu-nastaliq') || defaultTpl
              : compatibleTemplates[i % compatibleTemplates.length] || defaultTpl)
          : defaultTpl;

        const bg = shuffledBgs[i % shuffledBgs.length];
        const cfg = JSON.parse(JSON.stringify(tpl.config));
        if (bg && variedDesigns) {
          // Keep light/white templates readable by only swapping dark backgrounds on dark templates
          const isLightTpl = tpl.id === 'tpl-minimal-white' || tpl.id === 'tpl-vintage-paper';
          if (!isLightTpl) {
            cfg.background.id = bg.id;
            cfg.background.filePath = bg.filePath;
          }
        } else if (bg && !variedDesigns) {
          cfg.background.id = bg.id;
          cfg.background.filePath = bg.filePath;
        }

        // Ensure at least one highlighted phrase in matching template accent color if quote has none
        let cardHighlights = q.highlights || [];
        if (cardHighlights.length === 0 && q.text.trim().length > 0) {
          const words = q.text.trim().split(/\s+/);
          const phrase = words.slice(0, Math.min(2, words.length)).join(' ');
          const accent = tpl.config.decorations?.color || '#E5B84B';
          cardHighlights = [
            { id: `auto-${i}`, start: 0, end: phrase.length, color: accent, bold: true, glow: true, glowColor: accent },
          ];
        }

        // Caption & hashtags
        let caption = q.caption || parallelCaptions[i]?.caption || '';
        let hashtags = q.hashtags || parallelCaptions[i]?.hashtags || '';
        if (parallelCaptions[i] && !q.caption) {
          await api.quotes.update({ ...q, caption, hashtags });
        }
        if (!caption) caption = `${q.text}`;
        if (!hashtags) hashtags = `#quotes #${(q.category || 'life').toLowerCase()} #mindset #dailywisdom`;

        csvLines.push(`${i + 1},"${q.text.replace(/"/g, '""')}","${caption.replace(/"/g, '""')}","${hashtags}"`);

        const dataUrl = await renderCardToDataUrl({
          quoteText: q.text,
          authorText: q.author,
          highlights: cardHighlights,
          config: cfg,
          brand: activeBrand,
          scale: 1,
          format: 'png',
        });

        const filename = formatBatchFilename(settings?.namingPattern || '{date}_{index}_{first-words}', {
          date: dateStr,
          index: i + 1,
          text: q.text,
          tag: q.category,
        });

        const saved = await api.gallery.saveCardExport({
          dataUrl,
          outputFolder: datedFolder,
          filename,
          format: 'png',
          quoteId: q.id,
          templateId: tpl.id,
          width: cfg.canvasWidth,
          height: cfg.canvasHeight,
          tags: q.tags,
          projectState: JSON.stringify({ quoteId: q.id, text: q.text, author: q.author, highlights: q.highlights, config: cfg }),
        });
        cardsRendered++;

        // Add to Planner
        const planDate = new Date();
        planDate.setDate(planDate.getDate() + i);
        await api.planner.upsert({
          date: planDate.toISOString().slice(0, 10),
          time: '18:00',
          platform: 'Instagram',
          quoteId: q.id,
          galleryItemId: saved.item.id,
          status: 'ready',
          notes: `Daily Pack #${i + 1}`,
          notified: false,
        });

        if (settings?.dailyPackIncludeReels) {
          setStatusMsg(`Rendering reel ${i + 1} of ${selectedQuotes.length}...`);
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
          await api.reel.render({
            bgPngBase64: bgPng,
            fgPngBase64: fgPng,
            width: cfg.canvasWidth,
            height: cfg.canvasHeight,
            duration: 8,
            motion: 'zoom-in',
            textAnimation: 'fade-in',
            animSpeed: 1,
            particles: 'dust',
            particleIntensity: 0.35,
            outputFolder: datedFolder,
            filename: `${filename}-reel.mp4`,
            quoteId: q.id,
            templateId: tpl.id,
          });
          reelsRendered++;
        }
      }

      await api.system.writeTextFile(`${datedFolder}/captions.csv`, csvLines.join('\n'));
      await refreshAll();
      setProgress(100);
      setStatusMsg('Daily Pack complete!');
      setDoneFolder(datedFolder);
      setSummary({ cards: cardsRendered, reels: reelsRendered, aiUsed });
      toast(`Daily Pack created: ${cardsRendered} cards!`, 'success');
    } catch (err: any) {
      toast(`Daily Pack failed: ${err?.message || err}`, 'error');
      setStatusMsg(`Error: ${err?.message || err}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-gold-400" /> One-Click Daily Pack
          </h3>
          <button
            onClick={() => !running && setShowDailyPack(false)}
            className="text-zinc-500 hover:text-zinc-200 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-zinc-400">
          Creates <strong className="text-zinc-200">{settings?.dailyPackCount || 5} quote cards</strong> (
          {settings?.hasGeminiKey ? 'using Gemini AI quotes' : 'from unused Library quotes — offline fallback'}),
          generates captions &amp; hashtags, schedules them in your Planner, and saves everything to a dated folder.
        </p>

        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={variedDesigns}
            disabled={running}
            onChange={(e) => setVariedDesigns(e.target.checked)}
            className="accent-gold-500 w-4 h-4"
          />
          <span>
            <strong className="text-gold-300">Mix Different Designs</strong> — use a different template layout &amp; background for each card
          </span>
        </label>

        {running && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span className="flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-gold-400" />
                {statusMsg}
              </span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 bg-surface-950 rounded-full overflow-hidden border border-zinc-800">
              <div className="h-full bg-gold-500 transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {summary && doneFolder && (
          <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/30 space-y-2">
            <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
              <CheckCircle2 className="w-4 h-4" /> Daily Pack Ready!
            </div>
            <div className="text-xs text-zinc-300">
              Exported {summary.cards} cards{summary.reels > 0 ? `, ${summary.reels} reels` : ''}, and captions.csv (
              {summary.aiUsed ? 'AI Generated' : 'Library Offline Fallback'}). Added to Gallery &amp; Planner.
            </div>
            <button
              onClick={() => api.system.openPath(doneFolder)}
              className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <FolderOpen className="w-3.5 h-3.5" /> Open Output Folder
            </button>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          {running ? (
            <button
              onClick={() => {
                cancelRef.current = true;
              }}
              className="px-4 py-2 rounded-xl bg-red-600/20 border border-red-500/40 text-red-300 text-sm"
            >
              Cancel
            </button>
          ) : (
            <button
              onClick={() => setShowDailyPack(false)}
              className="px-4 py-2 rounded-xl bg-surface-800 text-zinc-300 text-sm"
            >
              Close
            </button>
          )}
          <button
            onClick={runDailyPack}
            disabled={running}
            className="px-5 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-black font-semibold text-sm disabled:opacity-50 flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            {running ? 'Running...' : 'Run Daily Pack'}
          </button>
        </div>
      </div>
    </div>
  );
};
