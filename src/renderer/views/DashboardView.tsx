import React from 'react';
import {
  CalendarClock,
  Film,
  Image as ImageIcon,
  Layers,
  PenTool,
  Quote as QuoteIcon,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { assetUrl } from '../lib/api';

export const DashboardView: React.FC = () => {
  const {
    stats,
    gallery,
    setActiveTab,
    setShowDailyPack,
    setEditorState,
    openGalleryItemInEditor,
    activeBrand,
  } = useApp();

  const recentExports = gallery.slice(0, 8);

  const statCards = [
    { label: 'Total Quotes', value: stats.totalQuotes, icon: QuoteIcon, color: 'text-gold-400', bg: 'bg-gold-500/10' },
    { label: 'Unused Quotes', value: stats.unusedQuotes, icon: Sparkles, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
    { label: 'Cards Exported', value: stats.cardsExported, icon: ImageIcon, color: 'text-sky-400', bg: 'bg-sky-500/10' },
    { label: 'Reels Exported', value: stats.reelsExported, icon: Film, color: 'text-purple-400', bg: 'bg-purple-500/10' },
    { label: 'Posts Pending', value: stats.postsPending, icon: CalendarClock, color: 'text-amber-400', bg: 'bg-amber-500/10' },
  ];

  return (
    <div className="p-6 space-y-8 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Welcome back</h1>
          <p className="text-sm text-zinc-400 mt-0.5">
            Active brand:{' '}
            <span className="text-gold-400 font-medium">{activeBrand?.name || 'Khamosh Alfaaz'}</span>
          </p>
        </div>
        <button
          onClick={() => setShowDailyPack(true)}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold-500 to-amber-500 text-black font-semibold text-sm shadow-lg shadow-gold-500/20 hover:brightness-110 flex items-center gap-2"
        >
          <Sparkles className="w-4 h-4" /> One-Click Daily Pack
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {statCards.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className="p-4 rounded-2xl bg-surface-900 border border-zinc-800/80 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">{s.label}</span>
                <div className={`p-2 rounded-xl ${s.bg}`}>
                  <Icon className={`w-4 h-4 ${s.color}`} />
                </div>
              </div>
              <div className="text-3xl font-bold text-zinc-100">{s.value}</div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400 mb-3">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            onClick={() => {
              setEditorState({ quoteId: null, text: 'Pure soul always wins in the end.', author: '' });
              setActiveTab('editor');
            }}
            className="p-5 rounded-2xl bg-surface-900 hover:bg-surface-850 border border-zinc-800 hover:border-gold-500/40 text-left transition group"
          >
            <PenTool className="w-6 h-6 text-gold-400 mb-3 group-hover:scale-110 transition" />
            <div className="font-semibold text-zinc-100">New Card</div>
            <div className="text-xs text-zinc-400 mt-1">Open the live canvas editor</div>
          </button>

          <button
            onClick={() => setActiveTab('library')}
            className="p-5 rounded-2xl bg-surface-900 hover:bg-surface-850 border border-zinc-800 hover:border-gold-500/40 text-left transition group"
          >
            <Wand2 className="w-6 h-6 text-purple-400 mb-3 group-hover:scale-110 transition" />
            <div className="font-semibold text-zinc-100">Generate Quotes</div>
            <div className="text-xs text-zinc-400 mt-1">AI generator &amp; quote library</div>
          </button>

          <button
            onClick={() => setShowDailyPack(true)}
            className="p-5 rounded-2xl bg-surface-900 hover:bg-surface-850 border border-zinc-800 hover:border-gold-500/40 text-left transition group"
          >
            <Sparkles className="w-6 h-6 text-amber-400 mb-3 group-hover:scale-110 transition" />
            <div className="font-semibold text-zinc-100">Daily Pack</div>
            <div className="text-xs text-zinc-400 mt-1">Auto-create today&apos;s batch</div>
          </button>

          <button
            onClick={() => setActiveTab('batch')}
            className="p-5 rounded-2xl bg-surface-900 hover:bg-surface-850 border border-zinc-800 hover:border-gold-500/40 text-left transition group"
          >
            <Layers className="w-6 h-6 text-sky-400 mb-3 group-hover:scale-110 transition" />
            <div className="font-semibold text-zinc-100">Batch Export</div>
            <div className="text-xs text-zinc-400 mt-1">Render multiple cards at once</div>
          </button>
        </div>
      </div>

      {/* Recent Exports Strip */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Recent Exports</h2>
          <button
            onClick={() => setActiveTab('gallery')}
            className="text-xs text-gold-400 hover:text-gold-300"
          >
            View all in Gallery →
          </button>
        </div>

        {recentExports.length === 0 ? (
          <div className="p-10 rounded-2xl bg-surface-900 border border-dashed border-zinc-800 text-center text-zinc-500 text-sm">
            No exports yet. Open the Card Editor or run Daily Pack to create your first quote card!
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {recentExports.map((item) => (
              <button
                key={item.id}
                onClick={() =>
                  item.type === 'card' && item.projectState
                    ? openGalleryItemInEditor(item)
                    : setActiveTab('gallery')
                }
                className="group relative aspect-[4/5] rounded-xl overflow-hidden bg-surface-900 border border-zinc-800 hover:border-gold-500/50 transition"
              >
                {item.type === 'card' ? (
                  <img
                    src={assetUrl(item.filePath)}
                    alt="Export"
                    className="w-full h-full object-cover group-hover:scale-105 transition"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-surface-850 text-purple-400 gap-1">
                    <Film className="w-6 h-6" />
                    <span className="text-[10px] uppercase tracking-wider">MP4 Reel</span>
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
