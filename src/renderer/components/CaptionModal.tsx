import React, { useState } from 'react';
import { Copy, Sparkles, X } from 'lucide-react';
import { QUOTE_LANGUAGES } from '../../shared/constants';
import { Quote, QuoteLanguage } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';

interface Props {
  quote: Quote;
  onClose: () => void;
}

export const CaptionModal: React.FC<Props> = ({ quote, onClose }) => {
  const { settings, refreshAll, toast } = useApp();
  const [style, setStyle] = useState<'short' | 'emotional' | 'storytelling' | 'question' | 'cta'>('emotional');
  const [hashtagCount, setHashtagCount] = useState(12);
  const [includeEmoji, setIncludeEmoji] = useState(true);
  const [language, setLanguage] = useState<QuoteLanguage>(quote.language || 'English');
  const [caption, setCaption] = useState(quote.caption || '');
  const [hashtags, setHashtags] = useState(quote.hashtags || '');
  const [generating, setGenerating] = useState(false);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.ai.generateCaption({
        text: quote.text,
        style,
        hashtagCount,
        includeEmoji,
        language,
        brandVoice: settings?.brandVoice,
        bannedWords: settings?.bannedWords,
      });
      setCaption(res.caption);
      setHashtags(res.hashtags);
      toast('Caption & hashtags generated!', 'success');
    } catch (err: any) {
      toast(err?.message || 'AI failed — you can write or edit manually.', 'warning');
      if (!caption) {
        setCaption(`${quote.text}\n\nSave this for when you need a reminder.`);
      }
      if (!hashtags) {
        setHashtags('#quotes #deepquotes #mindset #life #wisdom #dailyquotes #khamoshalfaaz');
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    await api.quotes.update({ ...quote, caption, hashtags });
    await refreshAll();
    toast('Caption & hashtags saved to quote', 'success');
    onClose();
  };

  const copyAll = () => {
    navigator.clipboard.writeText(`${caption}\n\n${hashtags}`.trim());
    toast('Copied caption & hashtags to clipboard!', 'success');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-gold-400" /> Caption & Hashtag Generator
          </h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-surface-950 border border-zinc-800 text-sm text-zinc-300 italic">
          &ldquo;{quote.text}&rdquo;
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Style</label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value as any)}
              className="w-full px-2.5 py-2 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
            >
              <option value="short">Short</option>
              <option value="emotional">Emotional</option>
              <option value="storytelling">Storytelling</option>
              <option value="question">Question / Engagement</option>
              <option value="cta">With CTA</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as QuoteLanguage)}
              className="w-full px-2.5 py-2 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
            >
              {QUOTE_LANGUAGES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Hashtags ({hashtagCount})</label>
            <input
              type="range"
              min={3}
              max={30}
              value={hashtagCount}
              onChange={(e) => setHashtagCount(Number(e.target.value))}
              className="w-full accent-gold-500 mt-2"
            />
          </div>
          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeEmoji}
                onChange={(e) => setIncludeEmoji(e.target.checked)}
                className="accent-gold-500"
              />
              Include Emojis
            </label>
          </div>
        </div>

        <button
          onClick={handleGenerate}
          disabled={generating}
          className="w-full py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-black font-semibold text-sm disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          {generating ? 'Generating with AI...' : 'Generate Caption & Hashtags'}
        </button>

        <div>
          <label className="text-xs text-zinc-400 block mb-1">Caption</label>
          <textarea
            rows={4}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Write or generate caption..."
            className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-gold-500"
          />
        </div>

        <div>
          <label className="text-xs text-zinc-400 block mb-1">Hashtags</label>
          <textarea
            rows={2}
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            placeholder="#quotes #wisdom #life"
            className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-gold-300 focus:outline-none focus:border-gold-500"
          />
        </div>

        <div className="flex justify-between pt-2">
          <button
            onClick={copyAll}
            className="px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-200 text-sm flex items-center gap-2"
          >
            <Copy className="w-4 h-4" /> Copy All
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-xl bg-surface-800 text-zinc-300 text-sm">
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm"
            >
              Save to Quote
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
