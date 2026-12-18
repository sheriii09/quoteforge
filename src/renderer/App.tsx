import React, { useEffect } from 'react';
import {
  BookOpen,
  Calendar,
  Film,
  Grid,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Moon,
  Palette,
  PenTool,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { DailyPackModal } from './components/DailyPackModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingModal } from './components/OnboardingModal';
import { AppProvider, NavTab, useApp } from './context/AppContext';
import { api } from './lib/api';
import { BackgroundsView } from './views/BackgroundsView';
import { BatchView } from './views/BatchView';
import { DashboardView } from './views/DashboardView';
import { EditorView } from './views/EditorView';
import { GalleryView } from './views/GalleryView';
import { LibraryView } from './views/LibraryView';
import { PlannerView } from './views/PlannerView';
import { ReelsView } from './views/ReelsView';
import { SettingsView } from './views/SettingsView';
import { TemplatesView } from './views/TemplatesView';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<any> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'library', label: 'Library', icon: BookOpen },
  { id: 'editor', label: 'Editor', icon: PenTool },
  { id: 'backgrounds', label: 'Backgrounds', icon: ImageIcon },
  { id: 'templates', label: 'Templates', icon: Palette },
  { id: 'batch', label: 'Batch', icon: Layers },
  { id: 'reels', label: 'Reels', icon: Film },
  { id: 'planner', label: 'Planner', icon: Calendar },
  { id: 'gallery', label: 'Gallery', icon: Grid },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const Shell: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    brands,
    activeBrand,
    setActiveBrandId,
    setShowDailyPack,
    settings,
    refreshAll,
    setEditorState,
    loading,
    appVersion,
  } = useApp();

  // Global Ctrl+N shortcut & background auto-updater notification
  const [readyUpdateVersion, setReadyUpdateVersion] = React.useState<string | null>(null);
  const [splashProgress, setSplashProgress] = React.useState(0);
  const [splashDone, setSplashDone] = React.useState(false);

  useEffect(() => {
    const durationMs = 4500;
    const start = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setSplashProgress(pct);
      if (elapsed < durationMs) {
        rafId = requestAnimationFrame(tick);
      } else {
        setTimeout(() => setSplashDone(true), 150);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    const unsub = api.updater.onStatus((data) => {
      if (data.status === 'downloaded' && data.version) {
        setReadyUpdateVersion(data.version);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditorState({ quoteId: null, text: 'Write your quote here...', author: '', highlights: [] });
        setActiveTab('editor');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setActiveTab, setEditorState]);

  const toggleTheme = async () => {
    const next = settings?.theme === 'light' ? 'dark' : 'light';
    await api.settings.save({ theme: next });
    await refreshAll();
  };

  if (loading || !splashDone) {
    return (
      <div className="h-screen bg-surface-950 text-zinc-100 flex flex-col items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(229,184,75,0.12)_0%,transparent_60%)] pointer-events-none" />
        <div className="relative z-10 text-center space-y-5 px-6">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gold-400 to-amber-600 flex items-center justify-center text-black text-3xl font-bold shadow-2xl shadow-gold-500/30 mx-auto">
            Q
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-100">QuoteForge</h1>
            <p className="text-xs text-zinc-400 mt-1">Aesthetic Quote Cards &amp; Reels Studio</p>
          </div>
          <div className="space-y-2">
            <div className="w-56 h-1.5 bg-surface-800 rounded-full overflow-hidden mx-auto border border-zinc-800">
              <div
                className="h-full bg-gradient-to-r from-gold-500 to-amber-400 rounded-full transition-[width] duration-75"
                style={{ width: `${splashProgress}%` }}
              />
            </div>
            <div className="text-[11px] text-zinc-400 font-medium">{splashProgress}%</div>
          </div>
          <div className="pt-2">
            <span className="text-xs tracking-widest uppercase text-gold-400/90 font-semibold">
              Developed by Sheri
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex bg-surface-950 text-zinc-100 overflow-hidden">
      {/* Left Sidebar */}
      <aside className="w-56 bg-surface-900 border-r border-zinc-800/80 flex flex-col shrink-0">
        <div className="h-14 px-4 border-b border-zinc-800/80 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-gold-400 to-amber-600 flex items-center justify-center text-black font-bold shadow-lg shadow-gold-500/20">
            Q
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-zinc-100">QuoteForge</div>
            <div className="text-[10px] text-gold-400">Release v{appVersion}</div>
          </div>
        </div>

        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition ${
                  active
                    ? 'bg-gold-500/15 text-gold-300 border border-gold-500/30'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-surface-850 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-gold-400' : 'text-zinc-500'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-zinc-800/80 text-[11px] text-zinc-500">
          Offline-first • Local SQLite
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 px-5 border-b border-zinc-800/80 bg-surface-900/70 backdrop-blur-md flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-xs text-zinc-400">Brand Profile:</span>
            <select
              value={activeBrand?.id || ''}
              onChange={(e) => setActiveBrandId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-surface-950 border border-zinc-800 text-xs font-medium text-gold-300 focus:outline-none focus:border-gold-500"
            >
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            {readyUpdateVersion && (
              <button
                onClick={() => api.updater.installNow()}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs animate-pulse"
              >
                Update v{readyUpdateVersion} Ready — Restart
              </button>
            )}
            <button
              onClick={toggleTheme}
              title="Toggle Dark / Light Theme"
              className="p-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-300"
            >
              {settings?.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setShowDailyPack(true)}
              className="px-4 py-1.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-black font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-gold-500/20"
            >
              <Sparkles className="w-3.5 h-3.5" /> Daily Pack
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 overflow-y-auto">
          {activeTab === 'dashboard' && <DashboardView />}
          {activeTab === 'library' && <LibraryView />}
          {activeTab === 'editor' && <EditorView />}
          {activeTab === 'backgrounds' && <BackgroundsView />}
          {activeTab === 'templates' && <TemplatesView />}
          {activeTab === 'batch' && <BatchView />}
          {activeTab === 'reels' && <ReelsView />}
          {activeTab === 'planner' && <PlannerView />}
          {activeTab === 'gallery' && <GalleryView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>
      </div>

      <DailyPackModal />
      <OnboardingModal />
    </div>
  );
};

export const App: React.FC = () => (
  <ErrorBoundary>
    <AppProvider>
      <Shell />
    </AppProvider>
  </ErrorBoundary>
);

export default App;
